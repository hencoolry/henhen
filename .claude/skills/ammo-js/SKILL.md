---
name: ammo-js
description: Add real-time 3D physics to a web app or game with ammo.js, the Emscripten port of the Bullet engine - rigid bodies, collision shapes, gravity, collisions and contact events, raycasts, constraints and joints, soft bodies (cloth, rope, volumes), heightfield terrain, vehicles and character controllers, synced to three.js, Babylon.js or any renderer. Use when the user wants physics, falling or colliding objects, a physics playground, a driving or ragdoll demo, or is debugging ammo.js (objects not moving, falling through the floor, leaks, "Cannot read property of undefined").
---

# ammo.js: Bullet physics in JavaScript

ammo.js is Bullet compiled to JavaScript and WebAssembly. The API is Bullet's C++ API, reached through `Ammo.*`, so Bullet documentation applies almost one to one. Only what `ammo.idl` declares is exposed.

Source: https://github.com/kripken/ammo.js (zlib licence). This skill ships the official prebuilt builds in `vendor/` (commit in `vendor/VERSION`), because the `ammo.js` package on npm is years out of date.

## Pick a build

| File | When |
|---|---|
| `vendor/ammo.wasm.js` + `vendor/ammo.wasm.wasm` | Default. Fastest. The two files must be served together. |
| `vendor/ammo.js` | Single file, no `.wasm` to serve (asm.js). Slower; use when wasm hosting is awkward. |

Copy the files into the project (e.g. `public/lib/ammo/`). Do not hand-edit them.

Typed alternative: `npm i ammojs-typed` ships the same engine with TypeScript definitions. Prefer it in TypeScript projects; the API is identical.

## Loading

`Ammo` is a factory. Call it once and use the instance it resolves with. Nothing in `Ammo.*` works before that.

```html
<script src="/lib/ammo/ammo.wasm.js"></script>
<script type="module">
  const Ammo = await window.Ammo({
    locateFile: (file) => `/lib/ammo/${file}`,   // where ammo.wasm.wasm lives
  });
  start(Ammo);
</script>
```

Node (CommonJS):

```js
const Ammo = await require('./vendor/ammo.wasm.js')();
```

Bundlers (Vite, webpack): keep the files in the static/public folder and load the script tag above. Importing the Emscripten glue as an ES module usually breaks the `.wasm` path; if you do import it, pass `locateFile` and make sure the `.wasm` is emitted as an asset.

Run `node .claude/skills/ammo-js/scripts/smoke-test.cjs` to confirm a build works: it drops a ball onto the ground, raycasts it, and exits 0 when both results are right.

## Rules

1. **Always `new`.** `Ammo.btVector3(1,2,3)` without `new` returns garbage and later fails with `Cannot read property 'a' of undefined`.
2. **You own the memory.** Every `new Ammo.X()` lives on the wasm heap until `Ammo.destroy(obj)`. The garbage collector never frees it. Reuse temporaries (one `btTransform`, one `btVector3`) instead of allocating per frame, and destroy what you remove.
3. **Fixed time step.** `world.stepSimulation(deltaSeconds, maxSubSteps, 1/60)`. Pass real elapsed time; Bullet interpolates. If `deltaSeconds > maxSubSteps * fixedStep` the simulation runs slow motion, so raise `maxSubSteps` (10 is a good default) rather than the step size.
4. **Units are metres, kilograms, seconds.** Keep objects between ~0.05 m and ~100 m. A 1000-unit car or 0.001-unit marble jitters, tunnels and sleeps wrongly. Scale the render, not the physics.
5. **Mass 0 means static.** For dynamic bodies compute inertia with `shape.calculateLocalInertia(mass, inertia)` before building the body, or it will not rotate.
6. **Fields use `get_m_*` / `set_m_*`.** Struct members such as `m_hitPointWorld` are methods: `callback.get_m_hitPointWorld()`.
7. **Getters return views into the heap.** `trans.getOrigin()` is a live reference that changes on the next call. Copy numbers out (`.x()`, `.y()`, `.z()`) immediately.
8. **Wake bodies you move.** Sleeping bodies ignore forces and velocity changes: call `body.activate()` first, or `setActivationState(4)` (DISABLE_DEACTIVATION) for bodies you drive every frame.

## World

```js
const config     = new Ammo.btDefaultCollisionConfiguration();
const dispatcher = new Ammo.btCollisionDispatcher(config);
const broadphase = new Ammo.btDbvtBroadphase();
const solver     = new Ammo.btSequentialImpulseConstraintSolver();
const world      = new Ammo.btDiscreteDynamicsWorld(dispatcher, broadphase, solver, config);
world.setGravity(new Ammo.btVector3(0, -9.81, 0));
```

Soft bodies need a different world; see `references/advanced.md`.

## Rigid bodies

```js
const tmpTrans = new Ammo.btTransform();   // reused everywhere
const tmpVec   = new Ammo.btVector3();
const tmpQuat  = new Ammo.btQuaternion(0, 0, 0, 1);

function createBody(shape, mass, pos, quat = { x: 0, y: 0, z: 0, w: 1 }) {
  const transform = new Ammo.btTransform();
  transform.setIdentity();
  transform.setOrigin(new Ammo.btVector3(pos.x, pos.y, pos.z));
  transform.setRotation(new Ammo.btQuaternion(quat.x, quat.y, quat.z, quat.w));
  const motionState = new Ammo.btDefaultMotionState(transform);
  const inertia = new Ammo.btVector3(0, 0, 0);
  if (mass > 0) shape.calculateLocalInertia(mass, inertia);
  const info = new Ammo.btRigidBodyConstructionInfo(mass, motionState, shape, inertia);
  const body = new Ammo.btRigidBody(info);
  Ammo.destroy(info);
  world.addRigidBody(body);
  return body;
}

const ground = createBody(new Ammo.btBoxShape(new Ammo.btVector3(50, 0.5, 50)), 0, { x: 0, y: -0.5, z: 0 });
const ball   = createBody(new Ammo.btSphereShape(0.5), 1, { x: 0, y: 10, z: 0 });
ball.setRestitution(0.6);
ball.setFriction(0.5);
ball.setRollingFriction(0.05);
```

### Shapes

| Shape | Constructor | Notes |
|---|---|---|
| Box | `btBoxShape(halfExtents)` | Half extents, not full size. |
| Sphere | `btSphereShape(radius)` | Cheapest and most stable. |
| Capsule | `btCapsuleShape(radius, height)` | `height` excludes the caps. Best for characters. Also `btCapsuleShapeX/Z`. |
| Cylinder | `btCylinderShape(halfExtents)` | Y-up; `btCylinderShapeX/Z` for other axes. |
| Cone | `btConeShape(radius, height)` | |
| Infinite plane | `btStaticPlaneShape(normal, constant)` | Static only. |
| Convex hull | `btConvexHullShape()` then `addPoint(v, recalc)` | Dynamic meshes. Keep under ~100 points; pass `false` to `recalc` until the last point. |
| Triangle mesh | `btTriangleMesh` + `btBvhTriangleMeshShape(mesh, true, true)` | Static level geometry only. |
| Compound | `btCompoundShape()` then `addChildShape(localTransform, child)` | Several primitives on one body; cheaper than a hull. |
| Heightfield | `btHeightfieldTerrainShape(...)` | Terrain. See `references/advanced.md`. |

Shapes can be shared between bodies. Change scale with `shape.setLocalScaling(v)`. Default collision margin is 0.04 m; set `shape.setMargin(m)` smaller for tiny objects.

### Body types

- **Dynamic**: mass > 0. Driven by forces.
- **Static**: mass 0. Never moves.
- **Kinematic**: mass 0, moved by you each frame through its motion state.

```js
body.setCollisionFlags(body.getCollisionFlags() | 2);   // CF_KINEMATIC_OBJECT
body.setActivationState(4);                              // DISABLE_DEACTIVATION
// each frame:
tmpTrans.setIdentity();
tmpTrans.setOrigin(tmpVec);     // after tmpVec.setValue(x, y, z)
body.getMotionState().setWorldTransform(tmpTrans);
```

Collision flag values: `1` static, `2` kinematic, `4` no contact response (trigger), `8` custom material callback.

### Forces and motion

```js
body.activate();
body.applyCentralImpulse(new Ammo.btVector3(0, 5, 0));        // instant kick
body.applyImpulse(impulse, relativePos);                       // off-centre: also spins
body.applyCentralForce(force);                                 // continuous: call every step
body.applyTorqueImpulse(torque);
body.setLinearVelocity(v); body.setAngularVelocity(v);
body.setDamping(linear, angular);                              // 0..1 air drag
body.setAngularFactor(new Ammo.btVector3(0, 1, 0));            // lock rotation to Y
body.setLinearFactor(new Ammo.btVector3(1, 1, 0));             // keep in the XY plane (2D)
```

Fast small objects tunnel through thin walls. Enable continuous collision detection:

```js
body.setCcdMotionThreshold(radius);
body.setCcdSweptSphereRadius(radius * 0.8);
```

## Game loop and renderer sync (three.js)

```js
const rigidBodies = [];                       // three.js meshes with userData.physicsBody
let last = performance.now();

function tick(now) {
  const dt = Math.min((now - last) / 1000, 0.1);   // clamp after tab switches
  last = now;
  world.stepSimulation(dt, 10, 1 / 60);

  for (const mesh of rigidBodies) {
    const ms = mesh.userData.physicsBody.getMotionState();
    if (!ms) continue;
    ms.getWorldTransform(tmpTrans);
    const p = tmpTrans.getOrigin(), q = tmpTrans.getRotation();
    mesh.position.set(p.x(), p.y(), p.z());
    mesh.quaternion.set(q.x(), q.y(), q.z(), q.w());
  }
  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
```

Read through the motion state, not `body.getWorldTransform()`: the motion state is interpolated and gives smooth rendering between fixed steps.

Map bodies back to game objects with `body.setUserIndex(id)` and `getUserIndex()`, and keep a JS `Map` from id to object.

## Collisions

Every step, read the contact manifolds:

```js
const dispatcher = world.getDispatcher();
for (let i = 0, n = dispatcher.getNumManifolds(); i < n; i++) {
  const manifold = dispatcher.getManifoldByIndexInternal(i);
  if (manifold.getNumContacts() === 0) continue;
  const a = Ammo.btRigidBody.prototype.upcast(manifold.getBody0());
  const b = Ammo.btRigidBody.prototype.upcast(manifold.getBody1());
  for (let j = 0; j < manifold.getNumContacts(); j++) {
    const pt = manifold.getContactPoint(j);
    if (pt.getDistance() > 0) continue;            // not touching yet
    const pos = pt.getPositionWorldOnB();
    const impulse = pt.getAppliedImpulse();       // how hard they hit
    onHit(a.getUserIndex(), b.getUserIndex(), pos.x(), pos.y(), pos.z(), impulse);
  }
}
```

Triggers (sensors): set collision flag `4` on a body so it reports contacts without pushing anything.

Collision filtering: `world.addRigidBody(body, group, mask)` with bit flags. Two bodies collide when `(groupA & maskB) && (groupB & maskA)`. Bodies added without a group get Bullet's defaults: dynamic bodies are group `1` with mask `-1` (everything), static bodies are group `2` with mask `-3` (everything except other statics). Plan your own bits from `4` upward and include `2` in a mask whenever the body should still hit static geometry.

Single-pair test without stepping: `world.contactPairTest(a, b, callback)` with a `ConcreteContactResultCallback` whose `addSingleResult` you assign. Low-level contact hooks (`setContactAddedCallback`) need `Ammo.addFunction` and `Ammo.wrapPointer`; see `references/advanced.md`.

## Raycasts

```js
const from = new Ammo.btVector3(ox, oy, oz), to = new Ammo.btVector3(tx, ty, tz);
const ray = new Ammo.ClosestRayResultCallback(from, to);
world.rayTest(from, to, ray);
if (ray.hasHit()) {
  const p = ray.get_m_hitPointWorld();
  const n = ray.get_m_hitNormalWorld();
  const body = Ammo.btRigidBody.prototype.upcast(ray.get_m_collisionObject());
}
Ammo.destroy(ray);
```

`ClosestRayResultCallback` cannot be reset; create a fresh one per cast (or reuse and reset its `m_closestHitFraction` to 1 and `m_collisionObject` to null). `AllHitsRayResultCallback` returns every hit through `get_m_hitPointWorld()` arrays.

Mouse picking: unproject the cursor with the renderer (`THREE.Raycaster.setFromCamera`), then cast from the camera along that direction.

## Constraints (joints)

```js
const hinge = new Ammo.btHingeConstraint(bodyA, bodyB, pivotInA, pivotInB, axisInA, axisInB, true);
hinge.setLimit(-Math.PI / 2, Math.PI / 2, 0.9, 0.3, 1);
hinge.enableAngularMotor(true, targetVelocity, maxImpulse);
world.addConstraint(hinge, true);   // true: the two bodies stop colliding with each other
```

| Joint | Class |
|---|---|
| Ball and socket | `btPoint2PointConstraint(bodyA, bodyB, pivotA, pivotB)` |
| Hinge, door, wheel axle | `btHingeConstraint` |
| Slider, piston | `btSliderConstraint` |
| Weld | `btFixedConstraint` |
| Ragdoll shoulder | `btConeTwistConstraint` |
| Springs, any limits | `btGeneric6DofSpringConstraint` |

Remove with `world.removeConstraint(c)` before destroying either body.

## Cleanup

Destroy in reverse order of creation: constraints, then bodies (remove from the world first, then destroy the motion state and the body), then shapes, then the world, solver, broadphase, dispatcher and configuration.

```js
world.removeRigidBody(body);
Ammo.destroy(body.getMotionState());
Ammo.destroy(body);
```

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| `Cannot read property 'a' of undefined` | Missing `new`. |
| `Ammo.btVector3 is not a constructor` | Used the factory, not the resolved instance. `await Ammo()` first. |
| wasm 404 or `both async and sync fetching of the wasm failed` | `.wasm` not served next to the glue; pass `locateFile`. Serve over HTTP, not `file://`. |
| Object falls through the floor | Too fast or too small: enable CCD, shrink the step, thicken the ground; check you used half extents. |
| Body never moves or stops responding | It fell asleep: `activate()`, or `setActivationState(4)`. Or mass is 0. |
| Body slides but never rotates | Inertia not computed before construction. |
| Jitter when resting | Objects too small or too large for metres; reduce mass ratios above ~10:1 between touching bodies. |
| Memory keeps growing | Allocating `new Ammo.*` in the loop without `Ammo.destroy`. Reuse temporaries. |
| `Cannot enlarge memory arrays` / out of memory | Too many objects for the heap. Destroy unused objects; the bundled builds grow the heap automatically unless rebuilt with `-DALLOW_MEMORY_GROWTH=0`. |
| Slow motion | `stepSimulation` hitting `maxSubSteps`; raise it or simplify shapes (spheres, boxes, compounds over hulls and meshes). |

## Going further

- `references/advanced.md`: soft bodies, heightfield terrain, raycast vehicles, character controllers, contact callbacks, using the heap directly.
- The upstream demos are the best worked examples: https://github.com/kripken/ammo.js/tree/main/examples (cubes, rope, cloth, soft volumes, terrain, raycast picking, vehicle).
- Not exposed? Only classes in `ammo.idl` exist. Add them to the IDL and rebuild with Emscripten (`cmake -B builds && cmake --build builds`), or use Bullet from C++ via Emscripten's `-s USE_BULLET=1`.
