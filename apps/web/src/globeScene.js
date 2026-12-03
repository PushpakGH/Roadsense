// Lightweight geographic globe. Native Three.js preserves India focus, controls
// and report projections without shipping unused charting/geospatial layers.
import { AmbientLight, BackSide, CanvasTexture, DirectionalLight, Mesh, MeshBasicMaterial, MeshPhongMaterial, OrthographicCamera, Quaternion, Scene, SphereGeometry, SRGBColorSpace, Vector3, WebGLRenderer } from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import indiaOutline from "./assets/india-outline.json";
import land from "./assets/globe-land.json";

export function mountGlobe(host, onLoss, positionPins, onReady, initialDark) {
  const renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  // A single textured sphere replaces the unused ThreeGlobe layers/D3 stack.
  const textureCanvas = document.createElement("canvas");
  textureCanvas.width = 2048; textureCanvas.height = 1024;
  const texture = new CanvasTexture(textureCanvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  const geometry = new SphereGeometry(100, 96, 64);
  const material = new MeshPhongMaterial({ map: texture, shininess: 5 });
  const globe = new Mesh(geometry, material);
  const atmosphereGeometry = new SphereGeometry(102, 64, 48);
  const atmosphereMaterial = new MeshBasicMaterial({ color: "#649895", side: BackSide, transparent: true, opacity: .12 });
  const atmosphere = new Mesh(atmosphereGeometry, atmosphereMaterial);
  const getCoords = (lat, lng, altitude = 0) => {
    const a = lat * Math.PI / 180, b = lng * Math.PI / 180, radius = 100 * (1 + altitude);
    return { x: radius * Math.cos(a) * Math.sin(b), y: radius * Math.sin(a), z: radius * Math.cos(a) * Math.cos(b) };
  };
  function paint(dark) {
    const ctx = textureCanvas.getContext("2d"), width = textureCanvas.width, height = textureCanvas.height;
    const x = lng => ((lng + 90 + 360) % 360) / 360 * width;
    const y = lat => (90 - lat) / 180 * height;
    ctx.fillStyle = dark ? "#20343f" : "#b6d7d4"; ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = dark ? "#56757748" : "#4e898b30"; ctx.lineWidth = .7;
    for (let lng = -180; lng < 180; lng += 30) { ctx.beginPath(); ctx.moveTo(x(lng),0); ctx.lineTo(x(lng),height); ctx.stroke(); }
    for (let lat = -60; lat <= 60; lat += 30) { ctx.beginPath(); ctx.moveTo(0,y(lat)); ctx.lineTo(width,y(lat)); ctx.stroke(); }
    ctx.fillStyle = dark ? "#75949a" : "#517f7c";
    for (let i = 0; i < land.length; i += 2) {
      const lat = land[i] / 100, lng = land[i + 1] / 100;
      ctx.beginPath(); ctx.ellipse(x(lng),y(lat),1.9 / Math.max(.2,Math.cos(lat*Math.PI/180)),1.9,0,0,Math.PI*2); ctx.fill();
    }
    ctx.fillStyle = dark ? "#c58e53" : "#c78348";
    ctx.strokeStyle = dark ? "#ffd49a" : "#874a25"; ctx.lineWidth = .8;
    for (const polygon of indiaOutline.coordinates) {
      ctx.beginPath();
      for (const ring of polygon) {
        ring.forEach(([lng,lat],i) => i ? ctx.lineTo(x(lng),y(lat)) : ctx.moveTo(x(lng),y(lat)));
        ctx.closePath();
      }
      ctx.fill("evenodd"); ctx.stroke();
    }
    texture.needsUpdate = true;
  }
  const scene = new Scene();
  const light = new DirectionalLight("#e4fcff", 2);
  light.position.set(80, 180, 170);
  scene.add(globe, atmosphere, light, new AmbientLight("#c0d5d8", 1.7));
  const camera = new OrthographicCamera(-110, 110, 110, -110, 1, 700);
  // At unit zoom the frustum already fits the globe and its atmosphere.
  const overviewZoom = 0.7;
  camera.zoom = overviewZoom;
  camera.updateProjectionMatrix();
  const { x, y, z } = getCoords(20, 70, 2);
  camera.position.set(x, y, z);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enablePan = false;
  controls.enableZoom = false;
  controls.update();
  const canvas = renderer.domElement;
  host.append(canvas);
  const vertex = new Vector3();
  const direction = new Vector3();
  function draw() {
    renderer.render(scene, camera);
    direction.copy(camera.position).normalize();
    positionPins(point => {
      const coords = getCoords(point.lat, point.lng, 0.004);
      vertex.set(coords.x, coords.y, coords.z);
      const visible = vertex.dot(direction) > 0;
      vertex.project(camera);
      return { left: 50 * (1 + vertex.x), top: 50 * (1 - vertex.y), visible };
    });
  }
  const observer = new ResizeObserver(() => {
    renderer.setSize(host.clientWidth, host.clientHeight);
    draw();
  });
  observer.observe(host);
  canvas.addEventListener("webglcontextlost", onLoss);
  controls.addEventListener("change", draw);
  let readyFrame, motionFrame;
  let disposed = false;
  function stopMotion() { cancelAnimationFrame(motionFrame); }
  controls.addEventListener("start", stopMotion);
  readyFrame = requestAnimationFrame(() => {
    if (disposed) return;
    renderer.setSize(host.clientWidth, host.clientHeight);
    draw(); onReady();
  });
  let currentDark;
  let paletteFrame;
  function applyPalette(dark) {
    if (dark === currentDark) return;
    currentDark = dark;
    paint(dark);
    atmosphereMaterial.color.set(dark ? "#649895" : "#92b6af");
    cancelAnimationFrame(paletteFrame);
    paletteFrame = requestAnimationFrame(draw);
  }
  applyPalette(initialDark);
  return {
    applyPalette,
    redraw: draw,
    setFocused(focused) {
      stopMotion();
      const origin = camera.position.clone();
      const destination = focused ? getCoords(21, 82.5, 2) : { x, y, z };
      const target = new Vector3(destination.x, destination.y, destination.z).normalize();
      const arc = new Quaternion().setFromUnitVectors(origin.clone().normalize(), target);
      const rotation = new Quaternion();
      const fromZoom = camera.zoom;
      const toZoom = focused ? 2.55 : overviewZoom;
      const start = performance.now();
      const duration = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : focused ? 1100 : 800;
      function frame(now) {
        const p = duration ? Math.min(1, (now - start) / duration) : 1;
        // Establish the heading first, then let the lens settle on the report locations.
        const turn = Math.min(1, p / 0.78);
        rotation.identity().slerp(arc, turn * turn * (3 - 2 * turn));
        camera.position.copy(origin).applyQuaternion(rotation);
        const lens = p * p * p * (p * (p * 6 - 15) + 10);
        camera.zoom = fromZoom + (toZoom - fromZoom) * lens;
        camera.updateProjectionMatrix();
        controls.update();
        draw();
        if (p < 1) motionFrame = requestAnimationFrame(frame);
      }
      frame(start);
    },
    turn(direction) {
      camera.position.applyAxisAngle(new Vector3(0, 1, 0), direction * Math.PI / 12);
      controls.update();
    },
    dispose() {
      disposed = true;
      stopMotion();
      cancelAnimationFrame(readyFrame);
      cancelAnimationFrame(paletteFrame);
      observer.disconnect();
      canvas.removeEventListener("webglcontextlost", onLoss);
      controls.dispose();
      texture.dispose(); geometry.dispose(); material.dispose();
      atmosphereGeometry.dispose(); atmosphereMaterial.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
