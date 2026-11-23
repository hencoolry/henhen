# ammo.js: advanced topics

Every snippet assumes `Ammo` is the resolved instance and `world` exists (see SKILL.md). All API names here are checked against `ammo.idl` at the commit in `vendor/VERSION`.

## Soft bodies (rope, cloth, volumes)

Soft bodies need the soft-rigid world. Use it instead of `btDiscreteDynamicsWorld`:

```js
const config      = new Ammo.btSoftBodyRigidBodyCollisionConfiguration();
const dispatcher  = new Ammo.btCollisionDispatcher(config);
const broadphase  = new Ammo.btDbvtBroadphase();
const solver      = new Ammo.btSequentialImpulseConstraintSolver();
const softSolver  = new Ammo.btDefaultSoftBodySolver();
const world = new Ammo.btSoftRigidDynamicsWorld(dispatcher, broadphase, solver, config, softSolver);
world.setGravity(new Ammo.btVector3(0, -9.81, 0));
world.getWorldInfo().set_m_gravity(new Ammo.btVector3(0, -9.81, 0));   // soft bodies read this one
```

Create with `btSoftBodyHelpers`:

```js
const helpers = new Ammo.btSoftBodyHelpers();
const info = world.getWorldInfo();

// Rope: res = segments - 1, fixeds: 0 none, 1 first end, 2 last end, 3 both
const rope = helpers.CreateRope(info, new Ammo.btVector3(0, 5, 0), new Ammo.btVector3(4, 5, 0), segments - 1, 0);

// Cloth: corners 00, 10, 01, 11; fixeds is a bit mask of corners (1|2|4|8)
const cloth = helpers.CreatePatch(info, c00, c10, c01, c11, resX, resY, 0, true);

// Pressurised ball / volume from a render mesh: flat vertex floats and triangle indices
const blob = helpers.CreateFromTriMesh(info, vertexFloats, triangleIndices, triangleIndices.length / 3, true);

const cfg = cloth.get_m_cfg();
cfg.set_viterations(10);        // velocity solver iterations
cfg.set_piterations(10);        // position solver iterations: higher = stiffer
cloth.setTotalMass(0.9, false);
Ammo.castObject(cloth, Ammo.btCollisionObject).getCollisionShape().setMargin(0.05);
world.addSoftBody(cloth, 1, -1);
cloth.setActivationState(4);
```

Soft bodies collide with boxes, spheres, hulls, compounds and triangle meshes, but not heightfields (see Heightfield terrain below).

Volumes: `cfg.set_kPR(pressure)` keeps a closed mesh inflated, `cfg.set_kDF(friction)`, `cfg.set_kDP(damping)`, and `cfg.set_collisions(0x11)` turns on soft-soft and soft-rigid cluster collisions. Call `blob.generateClusters(n)` when using cluster collisions.

Pin to a rigid body: `rope.appendAnchor(nodeIndex, rigidBody, disableCollision, influence)` with influence 0..1.

Render each frame by copying node positions into the mesh buffer:

```js
const nodes = cloth.get_m_nodes();
const pos = geometry.attributes.position.array;
for (let i = 0, n = nodes.size(); i < n; i++) {
  const p = nodes.at(i).get_m_x();
  pos[i * 3] = p.x(); pos[i * 3 + 1] = p.y(); pos[i * 3 + 2] = p.z();
}
geometry.attributes.position.needsUpdate = true;
geometry.computeVertexNormals();
```

`CreateFromTriMesh` needs a mesh with merged duplicate vertices (three.js: `BufferGeometryUtils.mergeVertices`), and the render mesh must use the same vertex order; keep an index map if not.

## Heightfield terrain

Heights must live on the wasm heap as 32-bit floats:

```js
const ptr = Ammo._malloc(4 * width * depth);
for (let i = 0; i < width * depth; i++) Ammo.HEAPF32[(ptr >> 2) + i] = heights[i];

const shape = new Ammo.btHeightfieldTerrainShape(
  width, depth, ptr,
  1,            // heightScale (ignored for float data)
  minHeight, maxHeight,
  1,            // up axis: 1 = Y
  'PHY_FLOAT',  // also 'PHY_UCHAR', 'PHY_SHORT'
  false         // flipQuadEdges
);
shape.setLocalScaling(new Ammo.btVector3(sizeX / (width - 1), 1, sizeZ / (depth - 1)));
shape.setMargin(0.05);

// Bullet centres the shape between min and max height: offset the body to match the render mesh.
const terrain = createBody(shape, 0, { x: 0, y: (minHeight + maxHeight) / 2, z: 0 });
```

The prebuilt builds export `_malloc` but not `_free`, so heap memory you allocate is never returned. Allocate the height buffer once, keep `ptr` for the life of the page, and reuse it: to edit terrain, write new floats to the same memory and no rebuild is needed.

**Soft bodies fall straight through heightfields.** Tested against the bundled build: cloth rests on box, compound, convex-hull and triangle-mesh ground, but passes through a heightfield even with cluster collisions on. When cloth, rope or soft volumes must land on terrain, build the terrain as a `btBvhTriangleMeshShape` from the same height grid instead (two triangles per grid cell).

## Raycast vehicle

```js
const chassis = createBody(new Ammo.btBoxShape(new Ammo.btVector3(0.9, 0.3, 2)), 800, startPos);
chassis.setActivationState(4);

const tuning  = new Ammo.btVehicleTuning();
const caster  = new Ammo.btDefaultVehicleRaycaster(world);
const vehicle = new Ammo.btRaycastVehicle(tuning, chassis, caster);
vehicle.setCoordinateSystem(0, 1, 2);       // right X, up Y, forward Z
world.addAction(vehicle);

const down = new Ammo.btVector3(0, -1, 0), axle = new Ammo.btVector3(-1, 0, 0);
function addWheel(isFront, pos, radius) {
  const w = vehicle.addWheel(pos, down, axle, 0.6 /* suspension rest */, radius, tuning, isFront);
  w.set_m_suspensionStiffness(20);
  w.set_m_wheelsDampingRelaxation(2.3);
  w.set_m_wheelsDampingCompression(4.4);
  w.set_m_frictionSlip(1000);
  w.set_m_rollInfluence(0.2);
}
// add 4 wheels: indices 0, 1 front; 2, 3 rear

// every frame
vehicle.applyEngineForce(engine, 2); vehicle.applyEngineForce(engine, 3);
vehicle.setBrake(brake, 0); vehicle.setBrake(brake, 1); vehicle.setBrake(brake, 2); vehicle.setBrake(brake, 3);
vehicle.setSteeringValue(steer, 0); vehicle.setSteeringValue(steer, 1);
for (let i = 0; i < vehicle.getNumWheels(); i++) {
  vehicle.updateWheelTransform(i, true);
  const t = vehicle.getWheelTransformWS(i);   // copy getOrigin() / getRotation() into the wheel mesh
}
const kmh = vehicle.getCurrentSpeedKmHour();
```

Rolling over too easily: lower `rollInfluence` or the chassis centre of mass (use a compound shape with the box offset upward).

## Character controller

A kinematic capsule that walks, steps up and jumps:

```js
// Required once, or the ghost never sees overlaps:
world.getBroadphase().getOverlappingPairCache().setInternalGhostPairCallback(new Ammo.btGhostPairCallback());

const shape = new Ammo.btCapsuleShape(0.4, 1.0);
const ghost = new Ammo.btPairCachingGhostObject();
const t = new Ammo.btTransform(); t.setIdentity(); t.setOrigin(new Ammo.btVector3(0, 2, 0));
ghost.setWorldTransform(t);
ghost.setCollisionShape(shape);
ghost.setCollisionFlags(16);                  // CF_CHARACTER_OBJECT
const controller = new Ammo.btKinematicCharacterController(ghost, shape, 0.35 /* step height */, 1 /* Y up */);
controller.setGravity(9.81 * 3);              // snappier than real gravity
controller.setJumpSpeed(8);
controller.setMaxSlope(Math.PI / 4);
world.addCollisionObject(ghost, 32, 1 | 2);   // own group; collides with dynamic and static
world.addAction(controller);

// every frame, before stepSimulation: displacement per step, not a velocity
walkDir.setValue(moveX * speed / 60, 0, moveZ * speed / 60);
controller.setWalkDirection(walkDir);
if (jumpPressed && controller.onGround()) controller.jump();
// position: ghost.getWorldTransform().getOrigin()
```

`setWalkDirection` keeps moving until set again, so set it to zero when there is no input. The controller does not push dynamic bodies; apply impulses yourself on contact if needed.

## Triggers with ghost objects

```js
const sensor = new Ammo.btGhostObject();
sensor.setCollisionShape(new Ammo.btBoxShape(new Ammo.btVector3(2, 2, 2)));
sensor.setWorldTransform(t);
sensor.setCollisionFlags(4);                  // no contact response
world.addCollisionObject(sensor, 64, -1);
// after stepping:
for (let i = 0; i < sensor.getNumOverlappingObjects(); i++) {
  const body = Ammo.btRigidBody.prototype.upcast(sensor.getOverlappingObject(i));
}
```

Overlaps are broadphase (bounding box) results. Confirm a real touch with `world.contactPairTest` when it matters.

## Contact callbacks

For per-contact hooks inside the solver (custom friction, one-way platforms), register a JS function on the wasm table:

```js
body.setCollisionFlags(body.getCollisionFlags() | 8);   // CF_CUSTOM_MATERIAL_CALLBACK
const fn = (cpPtr, obj0WrapPtr, partId0, index0, obj1WrapPtr, partId1, index1) => {
  const cp   = Ammo.wrapPointer(cpPtr, Ammo.btManifoldPoint);
  const obj0 = Ammo.wrapPointer(obj0WrapPtr, Ammo.btCollisionObjectWrapper).getCollisionObject();
  const obj1 = Ammo.wrapPointer(obj1WrapPtr, Ammo.btCollisionObjectWrapper).getCollisionObject();
  // read or modify cp here
  return 0;
};
world.setContactAddedCallback(Ammo.addFunction(fn, Ammo.CONTACT_ADDED_CALLBACK_SIGNATURE));
```

Set it back with `world.setContactAddedCallback(null)` when done. The prebuilt builds do not export `removeFunction`, so register each callback once and reuse it rather than adding new ones repeatedly. Prefer the manifold loop in SKILL.md unless you need to change contacts before they are solved.

## Pointers and casting

- `Ammo.getPointer(obj)` gives the heap address; equal addresses mean the same native object. `Ammo.compare(a, b)` does that check.
- `Ammo.wrapPointer(ptr, Ammo.Class)` turns an address into a JS wrapper.
- `Ammo.castObject(obj, Ammo.Class)` reinterprets a wrapper as another class (no runtime check).
- `Ammo.btRigidBody.prototype.upcast(collisionObject)` is the safe cast from a collision object to a rigid body, and `Ammo.btSoftBody.prototype.upcast` for soft bodies.
- Wrappers are cached per pointer, so attaching JS properties to them is unreliable across calls. Use `setUserIndex` plus a `Map`.

## Running physics in a Web Worker

Load ammo inside the worker (`importScripts('/lib/ammo/ammo.wasm.js')`, then `Ammo({ locateFile })`), step there, and post positions and quaternions back as one `Float32Array` per frame (transfer its buffer). The upstream `examples/webgl_demo/worker.js` is a working template. This keeps heavy scenes from blocking rendering.
