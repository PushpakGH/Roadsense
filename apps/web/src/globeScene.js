// Aceternity UI Globe's hexagon, atmosphere and ring layers, adapted for public
// report points and mounted directly in Three.js to keep the React 18 shell small.
import ThreeGlobe from "three-globe";
import { AmbientLight, DirectionalLight, OrthographicCamera, Scene, Vector3, WebGLRenderer } from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import countries from "./assets/countries.json";

export function mountGlobe(host, onLoss, positionPins, onReady) {
  const renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  const globe = new ThreeGlobe({ animateIn: false })
    .hexPolygonsData(countries)
    .hexPolygonResolution(3)
    .hexPolygonsTransitionDuration(0)
    .hexPolygonUseDots(true)
    .hexPolygonMargin(0.34)
    .hexPolygonColor(country => country.india ? "#ffc27c" : "#75949a")
    .showAtmosphere(true)
    .atmosphereColor("#649895")
    .atmosphereAltitude(0.07);
  globe.globeMaterial().color.set("#20343f");
  globe.globeMaterial().shininess = 5;
  const scene = new Scene();
  const light = new DirectionalLight("#e4fcff", 2);
  light.position.set(80, 180, 170);
  scene.add(globe, light, new AmbientLight("#c0d5d8", 1.7));
  const camera = new OrthographicCamera(-110, 110, 110, -110, 1, 700);
  const { x, y, z } = globe.getCoords(20, 70, 2);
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
      const coords = globe.getCoords(point.lat, point.lng, 0.004);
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
  globe.onGlobeReady(() => {
    if (disposed) return;
    readyFrame = requestAnimationFrame(() => {
      renderer.setSize(host.clientWidth, host.clientHeight);
      draw();
      onReady();
    });
  });
  globe.pauseAnimation();
  const firstFrame = requestAnimationFrame(draw);
  return {
    redraw: draw,
    setFocused(focused) {
      stopMotion();
      const origin = camera.position.clone();
      const destination = focused ? globe.getCoords(23, 81, 2) : { x, y, z };
      const target = new Vector3(destination.x, destination.y, destination.z);
      const fromZoom = camera.zoom;
      const toZoom = focused ? 3.1 : 1;
      const start = performance.now();
      const duration = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 850;
      function frame(now) {
        const p = duration ? Math.min(1, (now - start) / duration) : 1;
        const eased = p * p * (3 - 2 * p);
        camera.position.lerpVectors(origin, target, eased).setLength(origin.length());
        camera.zoom = fromZoom + (toZoom - fromZoom) * eased;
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
      cancelAnimationFrame(firstFrame);
      observer.disconnect();
      canvas.removeEventListener("webglcontextlost", onLoss);
      controls.dispose();
      globe._destructor();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
