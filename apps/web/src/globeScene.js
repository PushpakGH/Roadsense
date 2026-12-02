// Aceternity UI Globe's hexagon, atmosphere and ring layers, adapted for public
// report points and mounted directly in Three.js to keep the React 18 shell small.
import ThreeGlobe from "three-globe";
import { AmbientLight, DirectionalLight, OrthographicCamera, Scene, Vector3, WebGLRenderer } from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import countries from "./assets/countries.json";

export function mountGlobe(host, onLoss) {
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
    .atmosphereAltitude(0.07)
    .pointAltitude(0.009)
    .pointColor(() => "#ffb465")
    .pointRadius(1.15)
    .pointsMerge(true)
    .ringAltitude(0.014)
    .ringColor(() => progress => `rgba(255,181,92,${1 - progress})`)
    .ringMaxRadius(8)
    .ringPropagationSpeed(3)
    .ringRepeatPeriod(1700);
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
  const observer = new ResizeObserver(() => {
    renderer.setSize(host.clientWidth, host.clientHeight);
    renderer.render(scene, camera);
  });
  observer.observe(host);
  canvas.addEventListener("webglcontextlost", onLoss);
  let visible = true;
  let moving = false;
  function draw() { renderer.render(scene, camera); }
  function run() {
    const animate = visible && !document.hidden && moving;
    renderer.setAnimationLoop(animate ? draw : null);
    if (animate) globe.resumeAnimation();
    else globe.pauseAnimation();
    draw();
  }
  const visibility = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    run();
  });
  visibility.observe(host);
  controls.addEventListener("change", draw);
  document.addEventListener("visibilitychange", run);
  let pendingDraw;
  return {
    update(points, selected, play) {
      globe.pointsData(points).ringsData(play && selected ? [selected] : []);
      moving = play;
      run();
      // Globe layer updates are batched. Render their next frame even on pause.
      cancelAnimationFrame(pendingDraw);
      pendingDraw = requestAnimationFrame(draw);
    },
    turn(direction) {
      camera.position.applyAxisAngle(new Vector3(0, 1, 0), direction * Math.PI / 12);
      controls.update();
    },
    dispose() {
      observer.disconnect();
      cancelAnimationFrame(pendingDraw);
      visibility.disconnect();
      document.removeEventListener("visibilitychange", run);
      canvas.removeEventListener("webglcontextlost", onLoss);
      renderer.setAnimationLoop(null);
      controls.dispose();
      globe._destructor();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
