import * as T from "three";
import { stageScale } from "./startup.js";
import { makePressing } from "./pressing.js";

const vertex = `
uniform float bend;
varying vec2 cardUV;
varying vec3 world, normalWorld;
void main(){
  float a=position.x*bend;
  vec3 v=position;
  if(bend>.0001){v.x=sin(a)/bend;v.z=(1.-cos(a))/bend;}
  vec4 w=modelMatrix*vec4(v,1.);
  world=w.xyz; normalWorld=normalize(mat3(modelMatrix)*vec3(-sin(a),0.,cos(a)));
  cardUV=uv;gl_Position=projectionMatrix*viewMatrix*w;
}`;
const fragment = `
uniform sampler2D art;
uniform vec3 base,stage,core;
uniform float alpha,fog,hover,glint;
varying vec2 cardUV;
varying vec3 world,normalWorld;
void main(){
 vec2 q=abs((cardUV-.5)*vec2(2.5,1.5625))-vec2(1.25-.085,.78125-.085);
 float d=length(max(q,0.))+min(max(q.x,q.y),0.)-.085;
 float aa=max(.00001,fwidth(d)*1.2);
 float mask=1.-smoothstep(-aa,aa,d);if(mask<.002)discard;
 vec3 n=normalize(normalWorld),v=normalize(cameraPosition-world);
 float f=clamp(dot(n,v),0.,1.);
 vec3 c=gl_FrontFacing?texture2D(art,cardUV).rgb:base*.58;
 c*=.84+.16*f;
 c+=vec3(1.,.96,.95)*(.3*smoothstep(-.05,0.,d)+.22*pow(1.-f,3.))*(.35+max(0.,dot(n,normalize(core-world))));
 float g=cardUV.x*.85+cardUV.y*.4-glint;
 if(glint>-.4 && glint<1.6)c+=vec3(.2)*exp(-60.*g*g);
 gl_FragColor=vec4(mix(c+hover*.035,stage,fog),mask*alpha);
}`;
const backdrop = `
uniform vec2 center;
uniform float aspect,spin,travel,dim,light,t,arrival,spindle,thread,phase;
uniform vec3 stage,accent,keyColor;
uniform float grainWeight, lightAngle;
varying vec2 uvScreen;
void main(){
 vec2 p=(uvScreen-center)*vec2(aspect,1.);
 float r=length(p);
 float v=1.-smoothstep(.15,1.3,length((uvScreen-.5)*vec2(aspect,1.)));
 float halo=exp(-5.2*r);
 float grain=fract(sin(dot(gl_FragCoord.xy+fract(t),vec2(12.9898,78.233)))*43758.5453)-.5;
 vec2 lamp = vec2(.66 + .36*lightAngle, .63);
 float pool = exp(-3.6 * length((uvScreen - lamp)*vec2(aspect,1.)));
 vec3 base = stage * mix(.74,1.,v) + vec3(.029,.023,.019)*halo;
 vec3 wash = mix(keyColor * .092, (keyColor - vec3(.93)) * .15, light);
 base += wash * pool;
 // The hero needs the studio light and grain, but none of the spiral math.
 if (arrival == 0. && thread == 0.) {
   gl_FragColor=vec4(base+grain*.018*grainWeight,1.);
   return;
 }
 float a=atan(p.y,p.x),core=exp(-260.*r*r);
 float rays=pow((.5+.5*sin(9.*a+2.*spin))*(.5+.5*sin(23.*a-3.*spin+1.7)),3.)*exp(-2.4*r)*smoothstep(0.,.14,r);
 float rings=pow(1.-abs(fract(log(r+.001)*2.4-travel)-.5)*2.,22.)*smoothstep(.06,.35,r)*exp(-1.1*r);
 vec3 tint=mix(vec3(1.,.96,.95),accent,.5);
 vec3 dark=(stage*mix(.5,1.,v)+tint*(halo*.26+rays*.15)+rings*.04+vec3(1.,.97,.96)*core*.72)*(1.-dim*.6);
 vec3 day=mix(stage*mix(.9,1.,v),mix(vec3(1.),accent,.2),halo*.3)+rays*.09+core*.3-.025*rings;
 vec3 lit = mix(dark,mix(day,vec3(.955,.95,.94),dim*.55),light);
 // A few grooves carry the eye outward from the moving spindle. The
 // logarithmic spacing echoes the increasing depth between the sleeves.
 float run = log(max(r,.001)/max(spindle,.001));
 float turn = run*2.2 - (a+phase)*.47746483;
 float width = clamp(fwidth(turn),.003,.14);
 float trace = abs(fract(turn+.5)-.5);
 float line = 1.-smoothstep(.003,.005+width,trace);
 float edge = smoothstep(-.06,.05,run) * (1.-smoothstep(.12,1.85,run));
 float sheen = .48+.52*cos(2.*a + phase + run);
 vec3 glint = mix(vec3(1.,.83,.66),vec3(-.55,-.47,-.38),light);
 vec3 trail = glint * thread * edge * (.035+.29*line) * (.22+.78*sheen);
 gl_FragColor=vec4(mix(base,lit+wash*halo*.55,arrival)+trail+grain*.018*grainWeight,1.);
}`;

const clamp = T.MathUtils.clamp;
const smooth = T.MathUtils.smoothstep;
const approach = (a, b, rate, dt) =>
  T.MathUtils.lerp(a, b, 1 - Math.exp(-rate * dt));
const ink = (hex) => new T.Color().setStyle(hex, T.LinearSRGBColorSpace);
const vec = () => new T.Vector3();
const uni = (values) =>
  Object.fromEntries(
    Object.entries(values).map(([k, value]) => [k, { value }]),
  );

// A tall phone can have less horizontal room than the projected spiral.
// Retain a minimum horizontal field of view, then account for the moving
// corners of the bent cards during hover, rotation and section opening.
export function cameraFov(aspect) {
  const base = 64 - 14 * smooth(aspect, .85, 1.45);
  return Math.max(base, T.MathUtils.radToDeg(2 * Math.atan(.32 / aspect)));
}

export function fitCard(mesh, camera, bend, view, rightLimit = .93) {
  mesh.updateMatrix();
  view.multiplyMatrices(camera.matrixWorldInverse, mesh.matrix);
  const e = view.elements;
  const slope = .93 / camera.projectionMatrix.elements[0];
  const rightSlope = rightLimit / camera.projectionMatrix.elements[0];
  const leftY = .78125 * Math.abs(slope * e[6] - e[4]);
  const rightY = .78125 * Math.abs(rightSlope * e[6] + e[4]);
  let left = -Infinity, right = Infinity;
  // Match the vertex shader's 40 segments. Both ends of each vertical
  // edge are bounded by taking the absolute contribution of local Y.
  for (let col = 0; col <= 40; col++) {
    const u = col / 16 - 1.25;
    const x = bend > .0001 ? Math.sin(u * bend) / bend : u;
    const z = bend > .0001 ? (1 - Math.cos(u * bend)) / bend : 0;
    const center = e[0] * x + e[8] * z + e[12];
    const depth = e[2] * x + e[10] * z + e[14];
    left = Math.max(left, slope * depth - center + leftY);
    right = Math.min(right, -rightSlope * depth - center - rightY);
  }
  const shift = left > right ? (left + right) / 2 : clamp(0, left, right);
  if (shift) {
    const axis = camera.matrixWorld.elements;
    mesh.position.x += axis[0] * shift;
    mesh.position.y += axis[1] * shift;
    mesh.position.z += axis[2] * shift;
  }
}

export function makeVortex(stage, slot, art, entries, state, onFrame) {
  const renderer = new T.WebGLRenderer({
    antialias: true,
    powerPreference: "high-performance",
  });
  renderer.outputColorSpace = T.LinearSRGBColorSpace;
  stage.append(renderer.domElement);
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(50, 1, 0.05, 120);
  const core = vec(),
    projection = vec(),
    normal = vec(),
    up = vec(),
    right = vec(),
    target = vec();
  const cardView = new T.Matrix4(),
    basis = new T.Matrix4(),
    tilt = new T.Quaternion(),
    euler = new T.Euler();
  const stageColor = ink("#0d0809"),
    accent = ink(entries[0].color);
  const bgUniform = uni({
    center: new T.Vector2(0.5, 0.5),
    aspect: 1,
    spin: 0,
    travel: 0,
    dim: 0,
    light: 0,
    arrival: 0,
    spindle: 0, thread: 0, phase: 0,
    keyColor: new T.Vector3(),
    grainWeight: 1,
    lightAngle: 0,
    t: 0,
    stage: stageColor,
    accent,
  });
  const triangle = new T.BufferGeometry();
  triangle.setAttribute(
    "position",
    new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
  );
  const sky = new T.Mesh(
    triangle,
    new T.ShaderMaterial({
      uniforms: bgUniform,
      depthTest: false,
      depthWrite: false,
      vertexShader:
        "varying vec2 uvScreen;void main(){uvScreen=position.xy*.5+.5;gl_Position=vec4(position,1.);}",
      fragmentShader: backdrop,
    }),
  );
  sky.frustumCulled = false;
  sky.renderOrder = -100;
  scene.add(sky);
  const pressing = makePressing(scene);
  const textures = art.map((canvas) => {
    const t = new T.CanvasTexture(canvas);
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return t;
  });
  const colors = entries.map((x) => ink(x.color));
  const plane = new T.PlaneGeometry(2.5, 1.5625, 40, 1);
  const count = entries.length;
  const cards = Array.from({ length: count }, (_, j) => {
    const id = j % entries.length;
    const uniforms = uni({
      art: textures[id],
      base: colors[id],
      core,
      stage: stageColor,
      bend: 0.42,
      alpha: 0,
      fog: 0,
      hover: 0,
      glint: 2,
    });
    const mat = new T.ShaderMaterial({
      uniforms,
      vertexShader: vertex,
      fragmentShader: fragment,
      transparent: true,
      side: T.DoubleSide,
      depthWrite: false,
    });
    const mesh = new T.Mesh(plane, mat);
    scene.add(mesh);
    return {
      id,
      mesh,
      u: uniforms,
      progress: 0,
      from: 0,
      goal: 0,
      elapsed: 0,
      sign: 1,
      slot: 0,
    };
  });
  const mouse = new T.Vector2(),
    look = new T.Vector2(),
    ray = new T.Raycaster();
  let w = 0,
    h = 0,
    tall = false,
    disp = state.target,
    warp = 0,
    spin = 0,
    time = 0,
    dim = 0,
    over = -1,
    flight = -1,
    inside = false;
  let raf = 0,
    last = 0,
    visible = true;
  function resize() {
    w = stage.clientWidth;
    h = stage.clientHeight;
    tall = w / h < 0.85;
    camera.aspect = w / h;
    camera.fov = cameraFov(camera.aspect);
    camera.updateProjectionMatrix();
    renderer.setDrawingBufferSize(w, h, stageScale(w, h, devicePixelRatio));
    bgUniform.aspect.value = w / h;
  }
  new ResizeObserver(resize).observe(stage);
  resize();
  function point(event) {
    const box = stage.getBoundingClientRect();
    mouse.set(
      ((event.clientX - box.left) / w) * 2 - 1,
      1 - ((event.clientY - box.top) / h) * 2,
    );
  }
  stage.addEventListener("pointermove", (e) => {
    point(e);
    inside = e.pointerType === "mouse";
  });
  stage.addEventListener("pointerleave", () => {
    inside = false;
    mouse.set(0, 0);
  });
  function pick() {
    ray.setFromCamera(mouse, camera);
    const candidates = cards.filter(
      (c) => c.mesh.visible && c.u.alpha.value > 0.35,
    );
    const hit = ray.intersectObjects(
      candidates.map((c) => c.mesh),
      false,
    )[0];
    return hit ? cards.findIndex((c) => c.mesh === hit.object) : -1;
  }
  function open(id, hit) {
    flight =
      id < 0
        ? -1
        : (hit ??
          cards.findIndex(
            (c) => c.id === id && c.slot >= -0.95 && c.slot < entries.length,
          ));
    if (id >= 0 && flight < 0) flight = id;
    cards.forEach((c, j) => {
      const goal = Number(j === flight);
      if (goal === c.goal) return;
      c.from = c.progress;
      c.goal = goal;
      c.elapsed = 0;
      c.sign = Math.random() < 0.5 ? -1 : 1;
    });
  }
  // Start the hidden sleeve shaders before scrolling and spread the six
  // mipmap uploads over separate frames instead of one burst at first use.
  const programs = renderer.compileAsync(scene, camera);
  let priming = true;
  let uploaded = 0, finishWarmup;
  const ready = new Promise(resolve => { finishWarmup = resolve; });
  function draw(stamp) {
    raf = 0;
    // Side B covers the entire stage. Leave the GPU free for the rhythm game.
    if (state.gameOpen) {
      last = stamp;
      if (visible && !document.hidden) raf = requestAnimationFrame(draw);
      return;
    }
    if (uploaded < textures.length) renderer.initTexture(textures[uploaded++]);
    const dt = Math.min(0.05, (stamp - (last || stamp)) / 1000);
    last = stamp;
    const reduced = state.reduced,
      old = disp;
    // The same playhead drives the mask, light and geometry, including in reverse.
    disp = state.exitSlot ?? state.target;
    const arrival = smooth(state.handoff, .36, 1);
    bgUniform.arrival.value = smooth(state.handoff, 0.38, 0.77);
    // Removing whole revolutions must not trigger a velocity flash.
    const delta = disp - old;
    const motion = delta - count * Math.round(delta / count);
    warp = reduced
      ? 0
      : approach(
          warp,
          Math.min(1.3, (Math.abs(motion) / Math.max(0.001, dt)) * 0.32),
          5,
          dt,
        );
    dim = approach(dim, Number(state.caseId >= 0), 5, dt);
    if (!reduced) {
      time += dt;
      spin = 0.055 * Math.sin(time * 0.38) * (1 - dim * 0.7);
    }
    look.lerp(mouse, 1 - Math.exp(-3 * dt));
    camera.rotation.set(
      reduced ? 0 : look.y * 0.025 * arrival,
      reduced ? 0 : -look.x * 0.035 * arrival,
      0,
    );
    camera.updateMatrixWorld();
    const narrow = w / h < 0.6;
    const ax = narrow ? 0 : .35 + 1.25 * smooth(camera.aspect, .85, 1.45),
      ay = tall ? -0.75 : -0.68,
      r = narrow ? 1.98 : tall ? 2.34 : 2.65,
      z0 = tall ? -6.4 : -5.4,
      dz = tall ? 1.4 : 1.35;
    core.set(ax, ay, z0 - 12 * dz);
    projection.copy(core).project(camera);
    bgUniform.center.value.set((projection.x + 1) / 2, (projection.y + 1) / 2);
    stageColor.setStyle(
      state.light ? "#f3f0e8" : "#101011",
      T.LinearSRGBColorSpace,
    );
    accent.lerp(
      colors[
        state.caseId >= 0
          ? state.caseId
          : Math.round(disp) % count
      ],
      1 - Math.exp(-3 * dt),
    );
    const aperture = onFrame(
      disp, over < 0 ? -1 : cards[over].id,
      bgUniform.center.value.x, 1 - bgUniform.center.value.y, dt,
    );
    const { pose } = aperture;
    if (!reduced) bgUniform.center.value.set(pose.x, 1 - pose.y);
    bgUniform.spindle.value = pose.radius/h;
    bgUniform.phase.value = aperture.angle + pose.cue.unwind * 1.1;
    bgUniform.thread.value = reduced ? 0 :
      smooth(state.handoff,.2,.59) * (1 - .84*smooth(state.handoff,.69,1)) * (1-dim);
    bgUniform.spin.value = spin * 2 + .17 * Math.sin(disp * 2*Math.PI/count);
    bgUniform.travel.value = disp * 0.5 + time * 0.04;
    bgUniform.t.value = time;
    bgUniform.dim.value = dim;
    bgUniform.light.value = Number(state.light);
    const ambient = state.ambient;
    bgUniform.keyColor.value.fromArray(ambient.rgb).multiplyScalar(1/255);
    bgUniform.grainWeight.value = ambient.grain;
    bgUniform.lightAngle.value = ambient.angle;
    const tangent = Math.tan(T.MathUtils.degToRad(camera.fov / 2));
    // Only a peeling sleeve needs the panel's dimensions.
    if (flight >= 0 || cards.some(card => card.progress > 0)) {
      const box = slot.getBoundingClientRect(),
        screen = stage.getBoundingClientRect();
      const distance =
        (2.5 * h) /
        (2 * Math.max(40, Math.min(box.width, box.height * 1.6)) * tangent);
      target
        .set(
          ((((box.left + box.width / 2 - screen.left) / w) * 2 - 1) *
            distance *
            tangent *
            w) /
            h,
          (1 - ((box.top + box.height / 2 - screen.top) / h) * 2) *
            distance *
            tangent,
          -distance,
        )
        .applyMatrix4(camera.matrixWorld);
      tilt.setFromEuler(euler.set(
        reduced ? 0 : mouse.y * .1, reduced ? 0 : -mouse.x * .14, 0
      )).premultiply(camera.quaternion);
    }
    cards.forEach((c, j) => {
      let x = T.MathUtils.euclideanModulo(j - disp, count);
      if (x > count - 0.95) x -= count;
      c.slot = x;
      const u = c.u,
        m = c.mesh;

      c.elapsed += dt;
      const t = Math.min(
        1,
        c.elapsed / (reduced ? 0.32 : c.goal ? 0.95 : 0.85),
      );
      const ease = c.goal
        ? t < 0.5
          ? 4 * t * t * t
          : 1 - (-2 * t + 2) ** 3 / 2
        : 1 - (1 - t) ** 4;
      const p = (c.progress = T.MathUtils.lerp(c.from, c.goal, ease));
      const travel = reduced ? Number(p >= 0.5) : p;
      const hover = (u.hover.value = approach(
        u.hover.value,
        Number(j === over && !state.blocked),
        9,
        dt,
      ));
      // Fan the sleeves out from the circumference in sequence. Their
      // delay disappears before the first section becomes interactive.
      const bloom = reduced ? arrival :
        smooth(state.handoff, .36 + Math.max(0, x) * .032, .975);
      if (bloom === 0) {
        m.visible = false;
        u.alpha.value = 0;
        return;
      }
      const angle =
        (tall ? 1.95 : 2.75) +
        (reduced ? 0 : (1 - bloom) * 2.05) -
        x * (tall ? 1.02 : 1.04) * (1 - warp * 0.06) +
        spin;
      const co = Math.cos(angle),
        si = Math.sin(angle);
      m.position.set(
        ax + (r - hover * 0.32) * co,
        ay + (r - hover * 0.32) * si,
        z0 - x * dz * (1 + warp * 0.2) + hover * 0.3 - (tall ? 0.35 : 0.95),
      );
      if (!reduced && bloom < 1) {
        // Project the launch ring to the core plane, using the very same
        // screen-space center and radius as the pressing, even on a phone.
        const depth = -core.z;
        const unit = 2 * depth * tangent / h;
        projection.set(
          ((pose.x - .5)*w + co*pose.radius) * unit,
          ((.5 - pose.y)*h + si*pose.radius) * unit,
          -depth,
        ).applyMatrix4(camera.matrixWorld);
        m.position.lerp(projection, 1 - bloom);
      }
      m.position.lerp(target, travel);
      m.position.z += Math.sin(Math.PI * travel) * 0.7;
      normal
        .set(-co, -si, (tall ? 0.95 : 0.86) * (1 + hover * 0.35))
        .normalize();
      up.set(0, 1, 0).addScaledVector(normal, -normal.y).normalize();
      right.crossVectors(up, normal);
      m.quaternion
        .setFromRotationMatrix(basis.makeBasis(right, up, normal))
        .slerp(tilt, travel);
      m.rotateZ(Math.sin(Math.PI * travel) * 0.22 * c.sign);
      const fit = narrow ? 0.82 + 0.18 * travel : 1;
      m.scale.setScalar(
        fit *
          (1 + 0.035 * hover * (1 - travel)) *
          (reduced ? 1 : Math.max(0.001, bloom)),
      );
      u.bend.value =
        0.42 *
        (1 + warp * 0.9) *
        (1 - hover * 0.25) *
        (1 - smooth(travel, 0.12, 0.85));
      const back = smooth(x, 1.5, 11),
        fade =
          smooth(x, -0.95, -0.25) *
          (1 - back * 0.9) *
          (1 - smooth(x, count - 1.62, count - 0.95));
      u.alpha.value =
        smooth(bloom, 0, .8) *
        (fade + (1 - fade) * p) *
        (1 - dim * (1 - p) * 0.6) *
        (reduced ? Math.abs(2 * p - 1) : 1);
      u.fog.value = Math.min(1, back * 0.35 * (1 - p) + dim * (1 - p) * 0.6);
      u.glint.value = reduced ? 2 : u.glint.value + dt * 2.2;
      m.visible = u.alpha.value > 0.002;
      if (m.visible && (camera.aspect < 1.75 || w <= 760)) {
        // The section markers sit on the right on tablets, below on phones.
        const rightLimit = w <= 760 ? .93 : 1 - 2 * (.048 + 44 / w) * (1 - travel);
        fitCard(m, camera, u.bend.value, cardView, rightLimit);
      }
      m.material.depthTest = p <= 0.02;
      m.renderOrder = p > 0.02 ? 100 + p : -x;
    });
    pose.opacity *= 1 - dim * .88;
    pressing(camera, aperture, w, h, state.light, ambient);
    renderer.render(scene, camera);
    if (finishWarmup && uploaded === textures.length) {
      finishWarmup();
      finishWarmup = null;
    }
    const hit = inside && !state.blocked ? pick() : -1;
    if (hit !== over) {
      over = hit;
      if (hit >= 0) cards[hit].u.glint.value = -0.4;
    }
    if (visible && !document.hidden) raf = requestAnimationFrame(draw);
  }
  function loop() {
    if (priming) return;
    cancelAnimationFrame(raf);
    last = 0;
    if (visible && !document.hidden) raf = requestAnimationFrame(draw);
  }
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    loop();
  }).observe(stage);
  document.addEventListener("visibilitychange", loop);
  // A driver without parallel compilation can always finish on first draw.
  function begin() {
    if (!priming) return;
    priming = false;
    clearTimeout(deadline);
    loop();
  }
  const deadline = setTimeout(begin, 1500);
  programs.then(begin, begin);
  return {
    ready,
    open,
    hit(event) {
      point(event);
      const j = pick();
      return j < 0 ? null : { id: cards[j].id, j };
    },
  };
}
