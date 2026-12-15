import * as T from "three";

const smooth = (t, min, max) => {
  const n = Math.min(1, Math.max(0, (t - min) / (max - min)));
  return n * n * (3 - 2 * n);
};

// Integrate angular speed instead of restarting an animation each time the
// cursor crosses the rim. Both transitions can reverse partway through.
export function recordMotor() {
  return { angle: 0, brake: 0, aperture: 0, speed: 1, reveal: 0 };
}

export function stepRecord(motor, dt, hover, reduced) {
  if (reduced) {
    motor.speed = 0;
    motor.brake = 1;
    motor.aperture = motor.reveal = Number(hover);
    return;
  }
  const approach = (n, enter, leave) => hover
    ? Math.min(1, n + dt/enter) : Math.max(0, n - dt/leave);
  const previous = motor.speed;
  motor.brake = approach(motor.brake, .82, 1.12);
  motor.speed = 1 - smooth(motor.brake, 0, 1);
  // One leisurely turn every 16 seconds, with the paper and lacquer in sync.
  const turn = Math.PI * 2;
  motor.angle = (motor.angle + turn/16 * dt * (previous + motor.speed)/2) % turn;
  motor.aperture = approach(motor.aperture, .68, .48);
  motor.reveal = smooth(motor.aperture, 0, 1);
}

// Short, distance-based fade on every viewport, including tall phones.
export const portraitOpacity = (pixels) => 1 - smooth(pixels, 0, 56);

// Keep the actual pressing at the vanishing point. Reduced motion uses
// a stationary fade instead of the flight into the scene.
export function pressingCue(progress, reduced = false) {
  return {
    alpha: reduced ? 1 - smooth(progress, 0, .16) : 1,
    unwind: reduced ? 0 : smooth(progress, .34, .98),
  };
}

export function overRecord(layout, w, h, x, y) {
  return Math.hypot((x-layout.x)*w, (y-layout.y)*h) <= layout.radius;
}

export function recordLayout(w, h, introTop = h*.54) {
  const landscape = h <= 590 && w > h;
  const phone = w <= 760 && !landscape;
  // Crop along a single axis. Leave the entire paper label inside the
  // viewport and keep the phone's top strip free for navigation.
  const nav = 66;
  const radius = phone
    ? Math.max(1, Math.min(.545*w, (introTop - nav - 28)/1.41))
    : Math.min((w <= 980 ? .31 : .34)*w, .468*h);
  const x = phone ? .5 : 1 - .43*radius/w;
  const y = phone ? (nav + .41*radius)/h : .5;
  const side = Math.min(2.15*radius, (phone ? 1.05 : landscape ? .57 : .56)*w);
  // Aim the portrait into the visible part of the vinyl.
  const faceX = phone ? 0 : -.19;
  const faceY = phone ? .24 : 0;
  return { x, y, side, radius, phone, faceX, faceY };
}

export function pressingPose(layout, core, w, h, progress, pixels, reduced, reveal = 0) {
  const face = reveal * portraitOpacity(pixels);
  const cue = pressingCue(progress, reduced);
  // Keep the portrait registered until its 56px fade has completed. From
  // then on, use a single reversible dolly with no intermediate scale bounce.
  const flight = reduced ? 0 : Math.max(0, (pixels - 56) / Math.max(1, Math.round(.84*h) - 56));
  const drift = smooth(flight, 0, .47);
  const arc = 4 * drift * (1-drift);
  const distance = smooth(flight, 0, 1);
  const hub = Math.min(layout.radius, .061 * Math.min(w,h));
  // With motion reduced, the two stationary positions fade separately.
  const fixedHub = reduced && progress >= .5;
  const radius = fixedHub ? hub : layout.radius * Math.pow(hub / layout.radius, distance);
  const mix = (a,b) => a + (b-a)*drift;
  return {
    x: fixedHub ? core.x : mix(layout.x,core.x) + (layout.phone ? .036 : 0) * arc,
    y: fixedHub ? core.y : mix(layout.y,core.y) - (layout.phone ? 0 : .052) * arc,
    radius,
    turn: 2.65 * distance,
    bank: Math.sin(Math.PI * distance),
    face, drift, cue,
    opacity: fixedHub ? smooth(progress,.5,.85) : cue.alpha,
    pitch: Math.min(72, Math.max(28, layout.radius/(layout.phone ? 3.5 : 4.15))),
    scaleUV: layout.radius/layout.side,
    faceX: layout.faceX, faceY: layout.faceY,
  };
}

const surface = `
uniform float alpha, cut, light, lightAngle;
uniform vec3 keyColor;
uniform sampler2D label;
varying vec2 local;

uniform sampler2D portrait;
uniform vec3 windowSpot;
uniform float reveal, pitch, scaleUV;
uniform vec2 rotation, faceOffset;

void main() {
  float r = length(local);
  float a = atan(local.y, local.x);
  float fold = 1. - smoothstep(.12, .60, r);
  // Rotate the record under fixed studio lighting. The lens stays in screen space.
  vec2 disc = mat2(rotation.x,rotation.y,-rotation.y,rotation.x)*local;
  float turns = r*pitch + cut*a*.16 + .085*disc.x;
  float brushing = .5+.5*cos(atan(disc.y,disc.x)*2. + 2.6*r);
  float alias = smoothstep(.37, .83, fwidth(turns));
  if (r > 1.) discard;
  float groove = mix(.5 + .5*cos(6.2831853 * turns), .5, alias);
  float band = smoothstep(.2, .86, .5 + .5*cos(a * 2. - .35 + r * .35));
  float sweep = pow(max(0., cos(a - 1.2)), 20.) + pow(max(0., cos(a + 1.98)), 20.);
  vec3 ink = mix(vec3(.045,.04,.039), vec3(.085,.07,.059), light);
  ink += vec3(.22,.19,.15) * (.16*band + .35*sweep) * (.3 + .7*groove);
  ink += vec3(.53,.43,.33)*(.12 * smoothstep(.978,.996,r) + .030*groove);
  // Two grazing reflections show the grooves against a near-black stage.
  float sheen = pow(abs(cos(a + .67 - .24*cut - lightAngle)), 12.);
  float bevel = smoothstep(.972,.994,r);
  float tracks = smoothstep(.93,1.,cos(35.*r));
  vec3 reflection = vec3(.65,.71,.78)*(.11*band + .38*sheen + .09*sweep);
  reflection *= .50 + .50*groove;
  reflection += vec3(.96,.78,.61)*(.08*tracks + .30*bevel + .024*groove);
  ink += (1. - .62*light) * reflection * (.88 + .24*brushing);
  ink += keyColor * (.12 + .11*light) * sheen * (.36 + .64*groove);
  ink += (keyColor - vec3(.76)) * (.12*band + .27*bevel);
  // Only soften the paper beneath the moving lens. A wider feather keeps
  // the lettering from showing through the portrait as the lens opens.
  float d = length(local-windowSpot.xy) / max(.001,windowSpot.z);
  float labelLift = reveal * (1.-smoothstep(.48,1.24,d));
  float edge = abs(r - .32);
  ink += vec3(.19,.14,.10) * (1. - smoothstep(.001,.008,edge)) * (1.-labelLift);
  vec4 print = texture2D(label, disc / .64 + .5);
  vec3 paper = print.rgb * (.79 + .15 * band + .06*fold);
  float circle = 1. - smoothstep(.309,.319,r);
  ink = mix(ink, paper, circle*(1.-labelLift));
  // Keep the outer lip and paper intact, even when the label is subpixel.
  ink += vec3(.32,.24,.17) * bevel * cut;
  float opacity = mix(smoothstep(.023,.029,r),1.,labelLift);
  // The idle vinyl is completely independent of portrait information.
  if (reveal > 0.) {
    float mask = reveal * (1.-smoothstep(.36,1.,d)) * (1.-smoothstep(.84,.99,r));
    vec2 uv = (local - faceOffset) * scaleUV + vec2(.43,.64);
    vec4 pixel = textureLod(portrait,uv,0.);
    float luma = dot(pixel.rgb,vec3(.299,.587,.114));
    vec3 snapshot = clamp((luma-.5)*1.1+.5,0.,1.) * vec3(1.04,.962,.848);
    snapshot *= 1.-.09*step(3.,mod(gl_FragCoord.y,4.));
    // Preserve a hint of the groove texture under the window.
    snapshot += .024 * (groove-.5);
    ink += keyColor * .075 * mask;
    ink = mix(ink,snapshot,mask*pixel.a);
    opacity = mix(opacity,1.,mask*pixel.a);
  }
  gl_FragColor = vec4(ink, alpha*opacity*(1.-smoothstep(.995,1.,r)));
}`;

function labelTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d");
  g.fillStyle = "#e9d5ae";
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = "#a13c27";
  g.fillRect(0, 157, 256, 70);
  g.fillStyle = "#25201d";
  g.textAlign = "center";
  g.font = "bold 18px monospace";
  g.fillText("SOHAM PODDAR", 128, 58);
  g.font = "11px monospace";
  g.fillText("PERSONAL PRESSING", 128, 82);
  g.fillStyle = "#ffebc7";
  g.font = "italic 28px Georgia";
  g.fillText("Selected work", 128, 188);
  g.font = "10px monospace";
  g.fillText("SIDE A   /   33⅓", 128, 208);
  g.strokeStyle = "#574239";
  for (const radius of [110, 118]) {
    g.beginPath();
    g.arc(128, 128, radius, 0, 2 * Math.PI);
    g.stroke();
  }
  return new T.CanvasTexture(c);
}

export function makePressing(scene) {
  const object = new T.Group();
  const photo = new T.Texture();
  photo.magFilter = photo.minFilter = T.NearestFilter;
  photo.generateMipmaps = false;
  const u = {
    portrait: { value: photo },
    windowSpot: { value: new T.Vector3() },
    faceOffset: { value: new T.Vector2() },
    rotation: { value: new T.Vector2(1,0) },
    reveal: { value: 0 },
    pitch: { value: 55 },
    scaleUV: { value: .44 },
    alpha: { value: 0 },
    cut: { value: 0 },
    light: { value: 0 },
    keyColor: { value: new T.Vector3() },
    lightAngle: { value: 0 },
    label: { value: labelTexture() },
  };
  const front = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms: u,
      transparent: true,
      side: T.DoubleSide,
      depthTest: false,
      depthWrite: false,
      vertexShader: `varying vec2 local; void main(){ local=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: surface,
    }),
  );
  const rimMaterial = new T.MeshBasicMaterial({
    color: 0x443730, transparent: true, depthTest: false, depthWrite: false, side: T.DoubleSide,
  });
  const rim = new T.Mesh(new T.CylinderGeometry(1, 1, .026, 96, 1, true), rimMaterial);
  rim.rotation.x = Math.PI * .5;
  rim.position.z = -.013;
  rim.renderOrder = -91;
  front.renderOrder = -90;
  object.add(rim, front);
  scene.add(object);
  const rotation = new T.Quaternion(), euler = new T.Euler();
  return function update(camera, aperture, width, height, light, ambient) {
    const { pose, print, spot, windowRadius, angle } = aperture;
    const { cue, face, bank, opacity } = pose;
    object.visible = opacity > .002 && pose.radius > 0;
    if (!object.visible || !width || !height) return;
    if (print && photo.image !== print) {
      photo.image = print;
      photo.needsUpdate = true;
    }
    u.windowSpot.value.set(
      (spot.x - pose.x)*width/pose.radius,
      (pose.y - spot.y)*height/pose.radius,
      windowRadius/pose.radius
    );
    u.rotation.value.set(Math.cos(angle), Math.sin(angle));
    u.reveal.value = print ? face : 0;
    u.pitch.value = Math.min(pose.pitch, pose.radius * .29);
    u.scaleUV.value = pose.scaleUV;
    u.faceOffset.value.set(pose.faceX, -pose.faceY);
    const tan = Math.tan(T.MathUtils.degToRad(camera.fov / 2)), z = 6 + 16*cue.unwind;
    object.position.set(
      (pose.x * 2 - 1) * z * tan * width / height,
      (1 - pose.y * 2) * z * tan,
      -z,
    ).applyMatrix4(camera.matrixWorld);
    object.scale.setScalar(2 * z * tan * pose.radius / height);
    rotation.setFromEuler(euler.set(.48*bank, -.34*bank, 0));
    object.quaternion.copy(camera.quaternion).multiply(rotation);
    u.alpha.value = opacity;
    u.cut.value = cue.unwind;
    u.light.value = Number(light);
    u.keyColor.value.fromArray(ambient.rgb).multiplyScalar(1/255);
    u.lightAngle.value = ambient.angle;
    rimMaterial.color.setRGB(light ? .19 : .54, light ? .15 : .47, light ? .12 : .41);
    rimMaterial.opacity = opacity * .82;
  };
}
