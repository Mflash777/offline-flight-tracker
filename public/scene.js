// The view from behind the plane. One unit is 100 km; the camera is far higher than a real one so the Earth's curve shows.
import * as THREE from './vendor/three.module.min.js';
import { pointAt, clamp } from './geo.js';
import { makePlane } from './models.js';
import { planeFor } from './planes.js';
import { sunVector, axes, dot } from './sky.js';
const { d3 } = globalThis;
const R = 63.71, HEIGHT = 2, BACK = 4.3, PITCH = 0.475, YAW = -0.17, EXT = 0.4;

const ground = /* glsl */`
precision highp float;
uniform mat4 invProj, camWorld; uniform vec3 cam, right, up, fwd, sun, east0, north0; uniform vec2 res; uniform float time;
uniform sampler2D night, day, mask;
varying vec2 vUv;
const float R = 63.71;
float h1(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float h3(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float noise(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ return noise(p)*.5 + noise(p*2.1)*.27 + noise(p*4.3)*.15 + noise(p*8.7)*.08; }
// Colour of the air along the horizon for a given sun height there (-1 to 1) and height above the ground.
vec3 air(float s, float alt){
  float day_ = smoothstep(-.03, .3, s), dusk = smoothstep(-.34, -.05, s) * (1. - smoothstep(.02, .34, s));
  vec3 c = mix(vec3(.012,.02,.055), vec3(.05,.15,.38), day_) + vec3(.05,.045,.13) * dusk;
  c += (vec3(.05,.085,.2) + dusk*vec3(.26,.17,.33) + day_*vec3(.2,.36,.52)) * exp(-alt/1.1);
  c += (vec3(.09,.11,.20) + dusk*vec3(.52,.22,.18) + day_*vec3(.24,.30,.34)) * exp(-alt/.28);
  c += (dusk*vec3(.2,.13,.08) + (1.-day_)*vec3(.10,.07,.08)) * exp(-alt/.07);
  return c;
}
float sparks(vec2 ll, float size, float amount, float px){
  float band = floor(ll.y), k = max(.15, cos(radians(band + .5)));
  vec2 g = vec2(ll.x * k, ll.y) / size, c = floor(g), f = fract(g) - .5;
  float r = h1(c + band * 7.), on = step(r, amount);
  vec2 off = (vec2(h1(c + 3.1), h1(c + 9.7)) - .5) * .6;
  float w = max(.13, px / size * .75), far = smoothstep(.3, .9, px / size);
  float dotty = on * smoothstep(w, w * .25, length(f - off)) * (.35 + 1.3 * h1(c + 5.5));
  return mix(dotty, amount * .16, far);
}
void main(){
  vec4 v = invProj * vec4(vUv * 2. - 1., 1., 1.); vec3 d = normalize((camWorld * vec4(v.xyz / v.w, 0.)).xyz);
  float b = dot(cam, d), c = dot(cam, cam) - R * R, disc = b * b - c; vec3 col;
  float alt = max(0., sqrt(max(0., dot(cam, cam) - b * b)) - R); vec3 limb = normalize(cam - d * b);
  vec3 sunL = vec3(dot(sun, right), dot(sun, up), -dot(sun, fwd));
  float sLimb = dot(limb, sunL);
  if (disc > 0. && b < 0.) {
    float t = -b - sqrt(disc); vec3 n = (cam + d * t) / R; vec3 e = normalize(right * n.x + up * n.y - fwd * n.z);
    float s = dot(e, sun), face = max(.02, dot(-d, n));
    vec2 ll = vec2(degrees(atan(e.y, e.x)), degrees(asin(clamp(e.z, -1., 1.)))), uv = vec2(ll.x / 360. + .5, ll.y / 180. + .5);
    float px = t * 2. * invProj[1][1] / res.y, grazing = px / sqrt(face);
    float lod = max(0., log2(grazing * 10.));
    vec3 nt = textureLod(night, uv, lod).rgb, dt = textureLod(day, uv, lod).rgb;
    float land = textureLod(mask, vec2(dot(e, east0), dot(e, north0)) / ${(2 * EXT).toFixed(2)} + .5, max(0., log2(grazing * 100. / ${(2 * EXT * 6371 / 2048).toFixed(2)}))).r;
    // Night: dark ground, then city lights whose density comes from the NASA image.
    float rough = fbm(e * 190.);
    vec3 nc = mix(vec3(.012,.024,.062), vec3(.030,.042,.085) + rough * .045, land);
    vec3 nw = textureLod(night, uv, lod + 2.2).rgb;
    float l = clamp((nt.r - nt.b * .35 - .04) * 2.2, 0., 1.), wide = clamp((nw.r - nw.b * .4 - .006) * 5., 0., 1.);
    float deg = grazing * .9, dens = clamp(l * .75 + wide * .5, 0., .95) * mix(.2, 1., land);
    float roads = smoothstep(.045, .0, abs(noise(e * 420.) - .5)) * smoothstep(.05, .35, wide) * land;
    float clump = smoothstep(.3, .62, noise(e * 300.));
    float lit = sparks(ll, .13, dens * .5, deg) * 1.5 + sparks(ll, .06, dens * clump, deg) * 1.2 + sparks(ll, .03, dens * clump, deg) * .8 + roads * .4 * (.3 + dens);
    float dark = 1. - smoothstep(-.14, .06, s);
    nc += (vec3(1.,.66,.34) * lit * 1.7 + vec3(.95,.5,.2) * (l * l * .5 + wide * .13 * (.4 + clump))) * dark;
    // Day: the NASA colour image with the sharper coastline on top.
    vec3 dc = mix(vec3(.03,.10,.22) + dt * .25, dt * 1.05 + (rough - .5) * .1, land) * (.2 + 1.5 * max(0., s));
    dc *= mix(vec3(1.), vec3(1.25,.85,.62), 1. - smoothstep(0., .3, s));
    float lightUp = smoothstep(-.1, .16, s);
    col = nc * (1. - lightUp * .8) + dc * lightUp;
    // Clouds are decoration, not real weather.
    float cl = smoothstep(.53, .76, fbm(e * 26. + vec3(0., 0., time * .0006)) * .72 + fbm(e * 110.) * .3);
    vec3 cc = vec3(.035,.045,.085) + mix(vec3(.62,.36,.36), vec3(.9,.93,.98), smoothstep(0., .3, s)) * smoothstep(-.12, .3, s);
    col = mix(col, cc, cl * mix(.38, .72, lightUp));
    float haze = pow(1. - face, 5.) ; col = mix(col, air(dot(limb, sunL), 0.), clamp(haze * 1.05, 0., 1.));
  } else {
    col = air(sLimb, alt);
    vec2 q = vec2(atan(d.x, -d.z), asin(d.y)) * 90., g = floor(q); float st = step(.96, h1(g)) * smoothstep(.09, .02, length(fract(q) - .5)) * smoothstep(1., 4., alt) * (1. - smoothstep(-.25, 0., sLimb));
    col += st * h1(g + 4.) * .7;
  }
  float toSun = max(0., dot(d, sunL));
  col += vec3(1.,.62,.36) * pow(toSun, 24.) * .22 * smoothstep(-.2, .0, sLimb);
  col += (h1(gl_FragCoord.xy) - .5) / 255.;
  gl_FragColor = vec4(col, 1.);
}`;

export function createScene(canvas, land, label, { onMood }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.autoClear = false;
  const scene = new THREE.Scene(), back = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, .05, 400), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const tex = url => { const t = new THREE.TextureLoader().load(url, () => { dirty = true; }); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; return t; };
  let dirty = true;
  const chart = document.createElement('canvas'); chart.width = chart.height = 2048;
  const pen = chart.getContext('2d'), mask = new THREE.CanvasTexture(chart); mask.colorSpace = THREE.NoColorSpace; mask.minFilter = THREE.LinearMipmapLinearFilter;
  const V = () => ({ value: new THREE.Vector3() });
  const u = { invProj: { value: camera.projectionMatrixInverse }, camWorld: { value: camera.matrixWorld }, cam: V(), right: V(), up: V(), fwd: V(), sun: V(), east0: V(), north0: V(), res: { value: new THREE.Vector2() }, time: { value: 0 }, night: { value: tex('./img/night.jpg') }, day: { value: tex('./img/day.jpg') }, mask: { value: mask } };
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: u, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: ground, depthTest: false, depthWrite: false, toneMapped: false }));
  quad.frustumCulled = false; back.add(quad);

  let plane = null; const hangar = new Map();
  // Swaps in the shape for this type of plane, building each one only once.
  function choose(type, military) {
    const id = `${type}|${!!military}`; if (plane?.id === id) return;
    if (!hangar.has(id)) { const p = makePlane(planeFor(type, military)); p.id = id; p.g.position.set(0, R + HEIGHT, 0); hangar.set(id, p); }
    if (plane) scene.remove(plane.g); plane = hangar.get(id); scene.add(plane.g); dirty = true;
  }
  const sunLight = new THREE.DirectionalLight(0xffffff, 1), key = new THREE.DirectionalLight(0xfff1e2, 1.1), sky = new THREE.HemisphereLight(0xb4c2f5, 0x3a2a24, 1);
  key.position.set(-3, 6, 4); scene.add(sunLight, key, sky);
  const dashes = new THREE.InstancedMesh(new THREE.BoxGeometry(.016, .006, .17), new THREE.MeshBasicMaterial({ color: 0xffe2bd, toneMapped: false, transparent: true, opacity: .92 }), 90); dashes.frustumCulled = false; dashes.count = 0; scene.add(dashes);

  let state = null, path = null, anchor = null, heading = null, w = 1, h = 1, shift = 0, yaw = 0, tilt = 0, held = null, running = false, last = 0, end = null, slow = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function chartAt(pos) {
    if (anchor && d3.geoDistance(anchor, pos) < .012) return;
    anchor = [...pos]; const a = axes(pos); u.east0.value.set(...a.east); u.north0.value.set(...a.north);
    const pr = d3.geoOrthographic().rotate([-pos[0], -pos[1]]).scale(1024 / EXT).translate([1024, 1024]).clipAngle(26).precision(.3);
    pen.fillStyle = '#000'; pen.fillRect(0, 0, 2048, 2048); pen.beginPath(); d3.geoPath(pr, pen)(land); pen.fillStyle = '#fff'; pen.fill(); mask.needsUpdate = true;
  }
  function size() {
    const nw = innerWidth, nh = innerHeight; if (nw === w && nh === h && renderer.domElement.width > 1) return;
    w = nw; h = nh; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.setSize(w, h, false); renderer.getDrawingBufferSize(u.res.value); camera.aspect = w / h; dirty = true;
  }
  function route(a) {
    let n = 0; end = null;
    if (path && state.km != null) {
      const left = (path.km - state.km) / 100, camH = HEIGHT + BACK * Math.sin(PITCH), lim = (Math.acos(R / (R + camH)) + .05) * R - 3, stop = Math.min(left, lim), pts = [];
      const local = (s, lift) => {
        const e = axes(pointAt(path, state.km + s * 100)).up, k = Math.exp(-s / 3), mix = e.map((q, i) => q + (a.up[i] - pathUp[i]) * k), len = Math.hypot(...mix), r = (R + lift) / len;
        return new THREE.Vector3(dot(mix, a.right) * r, dot(mix, a.up) * r, -dot(mix, a.fwd) * r);
      };
      const pathUp = axes(pointAt(path, state.km)).up, lift = s => HEIGHT * Math.exp(-s / 6) + .12;
      const m = new THREE.Object3D();
      for (let s = .72; s < stop && n < 90; s += .34 + s * .02) { m.position.copy(local(s, lift(s))); m.lookAt(local(s + .1, lift(s + .1))); m.scale.set(1 + s * .16, 1, 1 + s * .06); m.updateMatrix(); dashes.setMatrixAt(n++, m.matrix); }
      if (left > .3) end = local(stop, lift(stop));
    }
    dashes.count = n; dashes.instanceMatrix.needsUpdate = true;
  }
  function frame(now) {
    if (!running) return;
    requestAnimationFrame(frame);
    if (!state || (!dirty && now - last < (slow ? 1000 : 41))) return;
    const dt = Math.min(.1, (now - last) / 1000); last = now; dirty = false; size();
    let turn = ((state.heading - heading + 540) % 360) - 180; heading += turn * (slow ? 1 : Math.min(1, dt * 1.5));
    const base = axes(state.pos), hr = heading * Math.PI / 180, mixv = (p, a, q, b) => p.map((x, i) => x * a + q[i] * b);
    const a = { up: base.up, right: mixv(base.east, Math.cos(hr), base.north, -Math.sin(hr)), fwd: mixv(base.north, Math.cos(hr), base.east, Math.sin(hr)) };
    const sun = sunVector(Date.now()), s = dot(a.up, sun), low = clamp((s + .3) / .3, 0, 1) * clamp((.35 - s) / .3, 0, 1), up = clamp((s + .08) / .3, 0, 1);
    u.right.value.set(...a.right); u.up.value.set(...a.up); u.fwd.value.set(...a.fwd); u.sun.value.set(...sun); u.time.value = now / 1000;
    if (!held) { yaw *= 1 - Math.min(1, dt * 1.2); tilt *= 1 - Math.min(1, dt * 1.2); }
    const y = YAW + yaw, t = PITCH + tilt;
    camera.position.set(-Math.sin(y) * Math.cos(t) * BACK, R + HEIGHT + Math.sin(t) * BACK, Math.cos(y) * Math.cos(t) * BACK); camera.lookAt(0, R + HEIGHT, 0);
    camera.setViewOffset(w, h, w > 800 ? -w * .14 : 0, shift, w, h); camera.updateMatrixWorld(); u.cam.value.copy(camera.position);
    const sway = slow ? 0 : now / 1000; plane.g.rotation.set(-.02 + Math.sin(sway * .5) * .008, 0, Math.sin(sway * .33) * .022);
    plane.flash.visible = !slow && (now % 1300) < 70; plane.trails.visible = state.flying && !(state.feet < 24000); if (!slow) for (const [o, axis, rate] of plane.spins) o.rotation[axis] += rate * dt; plane.trail.opacity = .55 + up * .3;
    sunLight.position.set(dot(sun, a.right), Math.max(.08, s), -dot(sun, a.fwd)); sunLight.color.setHSL(.07 + up * .04, 1 - up * .5, .62 + up * .2); sunLight.intensity = low * 2.4 + up * 2.2;
    sky.intensity = .75 + up * 1.4 + low * .5; key.intensity = 2 - up * 1.3;
    route(a);
    renderer.clear(); renderer.render(back, flat); renderer.render(scene, camera);
    if (end && state.code) { const q = end.clone().project(camera), x = (q.x + 1) / 2 * w, yy = (1 - q.y) / 2 * h; label.hidden = !(q.z < 1 && x > 8 && x < w - 8); label.style.transform = `translate(${x.toFixed(1)}px,${yy.toFixed(1)}px)`; label.classList.toggle('flip', x > w - 88); } else label.hidden = true;
    onMood(low > .25 ? 'dusk' : up > .4 ? 'day' : 'night');
  }
  let from = null;
  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); held = e.pointerId; from = [e.clientX, e.clientY, yaw, tilt]; });
  canvas.addEventListener('pointermove', e => { if (held !== e.pointerId) return; yaw = clamp(from[2] - (e.clientX - from[0]) * .005, -1.1, 1.1); tilt = clamp(from[3] + (e.clientY - from[1]) * .003, -.12, .5); dirty = true; });
  for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => { held = null; });

  return {
    // state: { pos, heading, km, flying, code, type, military, feet }
    set(next, onPath) { if (heading == null || !state || d3.geoDistance(state.pos, next.pos) > .05) heading = next.heading; path = onPath; state = next; choose(next.type, next.military); chartAt(next.pos); label.lastElementChild.textContent = next.code ?? ''; },
    // Keeps the plane in the clear space: at 56% of the height in flight, or above a tall panel.
    setCover(px) { shift = innerHeight / 2 - Math.min(innerHeight * .56, (innerHeight - px) * (px < innerHeight * .5 ? (innerHeight < 721 ? .88 : .8) : .66)); dirty = true; },
    run(on) { if (on && !running) { running = true; last = 0; dirty = true; requestAnimationFrame(frame); } if (!on) { running = false; label.hidden = true; } },
  };
}
