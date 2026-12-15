import assert from "node:assert/strict";
import test from "node:test";
import { pressingCue, portraitOpacity, recordLayout, overRecord, pressingPose, recordMotor, stepRecord } from "../src/pressing.js";
import * as T from "three";
import { cameraFov, fitCard } from "../src/vortex.js";

test("no portrait before interaction, including the reduced-motion path", () => {
  const w = 1280, h = 785, layout = recordLayout(w,h);
  for (const reduced of [false,true]) {
    const pose = pressingPose(layout,{x:.54,y:.52},w,h,0,0,reduced);
    assert.equal(pose.opacity,1);
    assert.equal(pose.face,0);
    assert.equal(pressingPose(layout,layout,w,h,0,0,reduced,1).face,1);
  }
  assert.equal(portraitOpacity(28),.5);
  assert.equal(portraitOpacity(56),0);
});

test("the cursor target is circular in screen pixels on desktop and phone", () => {
  for (const [w,h] of [[1280,785],[390,844],[320,568]]) {
    const layout = recordLayout(w,h);
    const {x,y,radius} = layout;
    const hit = (dx,dy) => overRecord(layout,w,h,x+dx*radius/w,y+dy*radius/h);
    assert.ok(hit(0,0) && hit(.99,0) && hit(0,-.99));
    assert.ok(!hit(.75,.75) && !hit(-1.01,0) && !hit(0,1.01));
  }
});

test("curved phone cards keep both outer edges within the viewport", () => {
  const mesh = new T.Object3D(), view = new T.Matrix4(), point = new T.Vector3();
  for (const [w,h] of [[320,720],[360,800],[375,844],[430,932],[600,810],[864,782],[1200,740]]) {
    const camera = new T.PerspectiveCamera(cameraFov(w/h), w/h, .05, 120);
    camera.rotation.set(.024,-.034,0);
    camera.updateMatrixWorld();
    for (const bend of [0,.42,.91]) for (let i=0;i<32;i++){
      const a = i * Math.PI / 16;
      mesh.position.set(2.4*Math.cos(a),-.75+2*Math.sin(a),-6);
      mesh.rotation.set(.7*Math.sin(a),-.78*Math.cos(a),.22);
      mesh.scale.setScalar(.83);
      const rightLimit = w <= 760 ? .93 : 1 - 2 * (.048 + 44 / w);
      fitCard(mesh,camera,bend,view,rightLimit);
      mesh.updateMatrixWorld();
      for(let j=0;j<=40;j++) for (const y of [-.78125,.78125]) {
        const u=j/16-1.25;
        point.set(bend ? Math.sin(u*bend)/bend : u, y, bend ? (1-Math.cos(u*bend))/bend : 0);
        point.applyMatrix4(mesh.matrixWorld).project(camera);
        assert.ok(point.x >= -.930001 && point.x <= rightLimit + .000001, w+"px at "+a);
      }
    }
  }
});

test("the landing vinyl remains visible through the spiral handoff", () => {
  assert.equal(pressingCue(0).alpha, 1);
  assert.equal(pressingCue(.55).alpha, 1);
  assert.equal(pressingCue(1).alpha, 1);
  assert.ok(pressingCue(.35).unwind < pressingCue(.8).unwind);
  assert.deepEqual([.7,.5,.2].map(x=>pressingCue(x)).reverse(), [.2,.5,.7].map(x=>pressingCue(x)));
});
test("reduced motion fades the stationary record without unwinding", () => {
  assert.equal(pressingCue(0,true).alpha,1);
  assert.equal(pressingCue(.2,true).alpha,0);
  for (let i=0; i<=10; i++) assert.equal(pressingCue(i/10,true).unwind,0);
});

test("the grooves stay registered to the print until the face fades, then meet the spindle", () => {
  for (const [w,h] of [[320,568],[390,844],[760,980],[1280,785],[900,415],[1920,1080]]) {
    const layout = recordLayout(w,h);
    const core = {x:.54,y:.52};
    const at = (p,reduced=false) => pressingPose(layout,core,w,h,p,.84*h*p,reduced,1);
    for (let pixels=0; pixels<=55; ++pixels) {
      const pose = at(pixels/(.84*h));
      assert.equal(pose.x,layout.x);
      assert.equal(pose.y,layout.y);
      assert.equal(pose.radius,layout.radius);
      assert.ok(pose.face>0);
    }
    for(let n=0;n<=100;n++){
      const pose=at(n/100);
      if (n<=65) assert.equal(pose.opacity,1);
      assert.ok(pose.radius>0);
      if (pose.drift > 0) assert.equal(pose.face,0);
      assert.equal(at(n/100,true).drift,0);
    }
    assert.equal(at(.6).x,core.x);
    assert.equal(at(.6).y,core.y);
    assert.equal(at(1).opacity,1);
    assert.ok(at(1).radius < layout.radius);
    for (let n=1; n<=100; ++n) {
      const a=at((n-1)/100), b=at(n/100);
      assert.ok(b.radius <= a.radius);
      assert.ok(b.turn >= a.turn && b.turn - a.turn < .06);
      assert.ok(b.opacity === 1 && b.radius > 0);
    }
    assert.deepEqual([0,.12,.32,.6,1].map(p=>at(p)),[1,.6,.32,.12,0].map(p=>at(p)).reverse());
  }
});

test("the home target is registered to the spindle in both motion modes", () => {
  for(const [w,h] of [[320,568],[390,844],[1024,768],[1440,900]]) {
    const layout=recordLayout(w,h), core={x:.55,y:.54};
    for (const reduced of [true,false]) {
      const pose=pressingPose(layout,core,w,h,1,Math.round(h*.84),reduced);
      assert.equal(pose.opacity,1);
      assert.equal(pose.x,core.x);
      assert.equal(pose.y,core.y);
      assert.equal(pose.face,0);
      assert.ok(Math.abs(pose.radius-.061*Math.min(w,h))<1e-6);
      assert.ok(overRecord(pose,w,h,core.x,core.y));
    }
  }
});

test("phone crops at the navigation edge and clears the label and intro", () => {
  for (const [w,h,top] of [[300,568,280],[375,650,300],[390,844,490],[600,810,381]]) {
    const {x,y,radius} = recordLayout(w,h,top);
    assert.ok(y*h - radius < 66 && y*h + radius <= top - 27);
    assert.ok(y*h - .32*radius > 66);
    assert.ok(Math.abs((y*h+radius-66)/(2*radius) - .705) < .001);
    assert.equal(x,.5);
  }
});

test("desktop crops the rim on the right and the whole label stays on screen", () => {
  for (const [w,h] of [[1440,900],[1920,1080],[1024,768],[768,1024],[844,390]]) {
    const {x,y,radius} = recordLayout(w,h);
    assert.ok(x*w+radius > w && x*w+.32*radius < w);
    assert.ok(x*w-radius > .51*w);
    assert.ok(Math.abs((w-x*w+radius)/(2*radius) - .715) < .001);
    assert.equal(y,.5);
  }
});

test("vinyl brakes to rest, holds still and resumes from the same angle", () => {
  const m = recordMotor();
  function advance(seconds,hover) {
    const count = Math.round(seconds*100);
    for(let i=0;i<count;i++) stepRecord(m,.01,hover,false);
  }
  advance(4,false);
  assert.ok(Math.abs(m.angle-Math.PI/2)<1e-8);
  advance(.15,true);
  assert.ok(m.speed > .8 && m.speed < 1);
  assert.ok(m.reveal > 0 && m.reveal < .2);
  advance(.8,true);
  assert.equal(m.speed,0);
  assert.equal(m.reveal,1);
  const still = m.angle;
  advance(3,true);
  assert.equal(m.angle,still);
  advance(.18,false);
  assert.ok(m.angle > still && m.angle-still < .01);
  assert.ok(m.speed > 0 && m.speed < .1 && m.reveal > .5);
  advance(1,false);
  assert.equal(m.speed,1);
  assert.equal(m.reveal,0);
});
test("rapid edge crossings preserve angular continuity at 30, 60 and 120 Hz", () => {
  const results = [30,60,120].map(hz=>{
    const m = recordMotor();
    for(const hover of [false,true,false,true,false]) {
      for(let i=0;i<hz*.4;i++) {
        const last={...m};
        stepRecord(m,1/hz,hover,false);
        assert.ok(m.angle>=last.angle && m.angle-last.angle<=.4/hz);
        assert.ok(Math.abs(m.speed-last.speed)<2/hz);
        assert.ok(Math.abs(m.reveal-last.reveal)<3.2/hz);
      }
    }
    return m.angle;
  });
  assert.ok(Math.max(...results)-Math.min(...results)<.001);
});
test("reduced motion leaves the vinyl still and the reveal usable", () => {
  const m = recordMotor();
  for (const hover of [false,true,false]) {
    stepRecord(m,.04,hover,true);
    assert.equal(m.angle,0);
    assert.equal(m.reveal,Number(hover));
  }
});
