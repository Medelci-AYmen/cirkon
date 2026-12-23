import {
  AmbientLight,
  Box3,
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  HemisphereLight,
  Mesh,
  MeshLambertMaterial,
  PerspectiveCamera,
  Scene,
  Sphere,
  Vector3,
  WebGLRenderer,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { groupOf } from "./material-groups";
import type { MeshGroup } from "./ifc-geometry.worker";

/** Affiche la maquette dans `container`. L'image n'est redessinée que si la vue change. */
export function showModel(container: HTMLElement, groups: MeshGroup[]) {
  const scene = new Scene();
  scene.add(new AmbientLight(0xffffff, 0.9));
  scene.add(new HemisphereLight(0xffffff, 0x8a9a90, 1.2));
  const sun = new DirectionalLight(0xffffff, 1.8);
  sun.position.set(3, 6, 4);
  scene.add(sun);

  const building = new Box3();
  const everything = new Box3();
  const meshes = groups.map(({ isSite, isTransparent, ...data }) => {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(data.positions, 3));
    geometry.setAttribute("normal", new BufferAttribute(data.normals, 3));
    geometry.setAttribute(
      "color",
      new BufferAttribute(new Uint8Array((data.positions.length / 3) * 4), 4, true),
    );
    geometry.setIndex(new BufferAttribute(data.indices, 1));
    geometry.computeBoundingBox();
    everything.union(geometry.boundingBox!);
    if (!isSite) building.union(geometry.boundingBox!);
    const material = new MeshLambertMaterial({
      vertexColors: true,
      transparent: isTransparent,
      depthWrite: !isTransparent,
      side: DoubleSide,
    });
    return new Mesh(geometry, material);
  });
  scene.add(...meshes);

  // Un grand terrain ne doit pas rendre le bâtiment minuscule.
  const { center, radius } = (
    building.isEmpty() ? everything : building
  ).getBoundingSphere(new Sphere());
  const camera = new PerspectiveCamera(40, 1, radius / 100, radius * 100);
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.domElement.style.display = "block";
  container.append(renderer.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.minDistance = radius * 0.3;
  controls.maxDistance = radius * 12;
  const render = () => renderer.render(scene, camera);
  controls.addEventListener("change", render);

  const reset = () => {
    const halfAngle = (camera.fov * Math.PI) / 360;
    const fit = Math.atan(Math.tan(halfAngle) * Math.min(1, camera.aspect));
    controls.target.copy(center);
    camera.position
      .copy(center)
      .addScaledVector(new Vector3(1, 0.75, 1.2).normalize(), radius / Math.sin(fit));
    controls.update();
    render();
  };

  /** Couleurs du fichier BIM, ou couleur du matériau principal si `materials` est donné. */
  const paint = (materials?: Record<string, string>) => {
    const color = new Color();
    groups.forEach(({ elements }, index) => {
      const attribute = meshes[index].geometry.getAttribute("color");
      for (const { globalId, color: [r, g, b, a], start, count } of elements) {
        if (materials) color.set(groupOf(materials[globalId ?? ""]).color);
        else color.setRGB(r, g, b, "srgb");
        const rgba = [color.r, color.g, color.b, a].map((v) => Math.round(v * 255));
        for (let i = start; i < start + count; i++) {
          (attribute.array as Uint8Array).set(rgba, i * 4);
        }
      }
      attribute.needsUpdate = true;
    });
    render();
  };
  paint();

  let placed = false;
  const observer = new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = container;
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
    if (placed) render();
    else reset();
    placed = true;
  });
  observer.observe(container);

  return {
    reset,
    paint,
    dispose() {
      observer.disconnect();
      controls.dispose();
      for (const mesh of meshes) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
