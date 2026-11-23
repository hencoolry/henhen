#!/usr/bin/env node
// Drops a 1 kg sphere onto a static ground box and checks it comes to rest on top.
// Usage: node smoke-test.cjs [path/to/ammo.wasm.js | path/to/ammo.js]
const path = require('path');
const build = path.resolve(process.argv[2] || path.join(__dirname, '..', 'vendor', 'ammo.wasm.js'));

require(build)().then((Ammo) => {
  const config = new Ammo.btDefaultCollisionConfiguration();
  const dispatcher = new Ammo.btCollisionDispatcher(config);
  const broadphase = new Ammo.btDbvtBroadphase();
  const solver = new Ammo.btSequentialImpulseConstraintSolver();
  const world = new Ammo.btDiscreteDynamicsWorld(dispatcher, broadphase, solver, config);
  const gravity = new Ammo.btVector3(0, -9.81, 0);
  world.setGravity(gravity);

  function makeBody(shape, mass, x, y, z) {
    const t = new Ammo.btTransform();
    t.setIdentity();
    const origin = new Ammo.btVector3(x, y, z);
    t.setOrigin(origin);
    const inertia = new Ammo.btVector3(0, 0, 0);
    if (mass > 0) shape.calculateLocalInertia(mass, inertia);
    const motion = new Ammo.btDefaultMotionState(t);
    const info = new Ammo.btRigidBodyConstructionInfo(mass, motion, shape, inertia);
    const body = new Ammo.btRigidBody(info);
    world.addRigidBody(body);
    Ammo.destroy(info); Ammo.destroy(inertia); Ammo.destroy(origin); Ammo.destroy(t);
    return body;
  }

  const groundHalf = new Ammo.btVector3(50, 0.5, 50);
  const groundShape = new Ammo.btBoxShape(groundHalf);
  const ground = makeBody(groundShape, 0, 0, -0.5, 0);      // top face at y = 0
  const ballShape = new Ammo.btSphereShape(0.5);
  const ball = makeBody(ballShape, 1, 0, 10, 0);

  const tmp = new Ammo.btTransform();
  for (let i = 0; i < 240; i++) world.stepSimulation(1 / 60, 10); // 4 simulated seconds
  ball.getMotionState().getWorldTransform(tmp);
  const y = tmp.getOrigin().y();

  // Raycast straight down from above the ball.
  const from = new Ammo.btVector3(0, 20, 0), to = new Ammo.btVector3(0, -20, 0);
  const ray = new Ammo.ClosestRayResultCallback(from, to);
  world.rayTest(from, to, ray);
  const hitY = ray.hasHit() ? ray.get_m_hitPointWorld().y() : NaN;

  // Clean up in reverse creation order.
  for (const b of [ball, ground]) { world.removeRigidBody(b); Ammo.destroy(b.getMotionState()); Ammo.destroy(b); }
  [ray, from, to, tmp, ballShape, groundShape, groundHalf, gravity, world, solver, broadphase, dispatcher, config].forEach((o) => Ammo.destroy(o));

  const restOk = Math.abs(y - 0.5) < 0.05;
  const rayOk = Math.abs(hitY - 1.0) < 0.05;
  console.log(`build: ${path.basename(build)}`);
  console.log(`ball rest height: ${y.toFixed(3)} (expect 0.500) ${restOk ? 'ok' : 'FAIL'}`);
  console.log(`ray hit height:   ${hitY.toFixed(3)} (expect 1.000) ${rayOk ? 'ok' : 'FAIL'}`);
  process.exit(restOk && rayOk ? 0 : 1);
});
