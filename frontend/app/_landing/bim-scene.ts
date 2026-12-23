import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  GridHelper,
  Group,
  HemisphereLight,
  Mesh,
  MeshLambertMaterial,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from "three";

type Header = {
  size: number;
  min: [number, number, number];
  groups: { code: string; lift: number; vertices: number; indices: number }[];
};

const COLORS: Record<string, string> = {
  CONCRETE: "#e9e3d6",
  STEEL: "#718a96",
  BLOCK: "#b66b48",
  ALUMINIUM: "#93a6ae",
  GLASS: "#a9cbd0",
  STONE: "#d5a47e",
  UNRESOLVED: "#879391",
};

/** Hauteur ajoutée à chaque niveau quand la maquette est ouverte, en mètres. */
const LIFTS = [0, 13, 27, 40];
/** Milieu de chaque niveau dans le bâtiment, en mètres. */
const MIDDLES = [4, 6, 6, 11];
const TURN = -0.55;

export type Anchor = { x: number; y: number };

async function load(url: string) {
  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error(`Maquette : ${response.status}`);
  const buffer = await new Response(
    response.body.pipeThrough(new DecompressionStream("gzip")),
  ).arrayBuffer();
  const length = new DataView(buffer).getUint32(0, true);
  const header: Header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length)));
  let offset = 4 + length;
  return {
    header,
    parts: header.groups.map((group) => {
      const positions = new Uint16Array(buffer, offset, group.vertices * 3);
      offset += Math.ceil(positions.byteLength / 4) * 4;
      const indices = new Uint32Array(buffer, offset, group.indices);
      offset += indices.byteLength;
      return { ...group, positions, indices };
    }),
  };
}

/** Maquette éclatée par niveau. Une image est dessinée seulement si quelque chose change. */
export async function createBimScene(
  container: HTMLElement,
  url: string,
  onDraw: (anchors: Anchor[]) => void,
) {
  const { header, parts } = await load(url);
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.domElement.className = "block size-full";
  container.append(renderer.domElement);

  const scene = new Scene();
  scene.add(new HemisphereLight(0xffffff, 0x4a5a5a, 1.7));
  const sun = new DirectionalLight(0xfff0dc, 2.6);
  sun.position.set(-70, 62, 48);
  scene.add(sun);

  const model = new Group();
  const centre = new Vector3(33, 0, -27);
  const scale = header.size / 65535;
  const floors = LIFTS.map(() => new Group());
  const materials: { material: MeshLambertMaterial; lift: number; opacity: number }[] = [];
  for (const { code, lift, positions, indices } of parts) {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(positions, 3));
    geometry.setIndex(new BufferAttribute(indices, 1));
    const opacity = code === "GLASS" ? 0.32 : 1;
    const material = new MeshLambertMaterial({
      color: new Color(COLORS[code]),
      flatShading: true,
      side: DoubleSide,
      transparent: true,
      opacity,
      depthWrite: opacity === 1,
    });
    const mesh = new Mesh(geometry, material);
    mesh.scale.setScalar(scale);
    mesh.position.set(...header.min).sub(centre);
    if (opacity < 1) mesh.renderOrder = 1;
    floors[lift].add(mesh);
    materials.push({ material, lift, opacity });
  }
  model.add(...floors);
  const grid = new GridHelper(120, 24, 0x718a96, 0x3d4d4d);
  grid.position.y = -1.3;
  model.add(grid);
  scene.add(model);

  const camera = new PerspectiveCamera(20, 1, 10, 1000);
  let progress = 0;
  let turn = 0;
  let frame = 0;
  const point = new Vector3();

  function draw() {
    frame = 0;
    const { clientWidth: width, clientHeight: height } = container;
    if (!width || !height) return;
    model.rotation.y = TURN + turn + (1 - progress) * 0.5;
    floors.forEach((floor, index) => {
      floor.position.y = LIFTS[index] * progress;
    });
    // La distance garde la maquette ouverte entière, en largeur comme en hauteur.
    const distance = Math.max(205, 275 / camera.aspect);
    const height3d = 10 + 15 * progress;
    camera.position.set(-0.32 * distance, height3d + 0.38 * distance, 0.87 * distance);
    camera.lookAt(0, height3d, 0);
    camera.updateMatrixWorld();
    model.updateMatrixWorld();
    renderer.render(scene, camera);
    onDraw(
      LIFTS.map((lift, index) => {
        let x = -Infinity;
        let y = 0;
        for (const [cx, cz] of [[-33, -27], [33, -27], [-33, 27], [33, 27]]) {
          point.set(cx, MIDDLES[index] + lift * progress, cz).applyMatrix4(model.matrixWorld).project(camera);
          if (point.x > x) {
            x = point.x;
            y = point.y;
          }
        }
        return { x: ((x + 1) / 2) * width, y: ((1 - y) / 2) * height };
      }),
    );
  }
  const request = () => {
    frame ||= requestAnimationFrame(draw);
  };

  const observer = new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = container;
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    draw();
  });
  observer.observe(container);

  // Glisser à l'horizontale fait tourner la maquette, le défilement vertical reste libre.
  let last: number | null = null;
  const down = (event: PointerEvent) => {
    last = event.clientX;
    container.setPointerCapture(event.pointerId);
  };
  const move = (event: PointerEvent) => {
    if (last === null) return;
    turn += (event.clientX - last) * 0.006;
    last = event.clientX;
    request();
  };
  const up = () => {
    last = null;
  };
  container.addEventListener("pointerdown", down);
  container.addEventListener("pointermove", move);
  container.addEventListener("pointerup", up);
  container.addEventListener("pointercancel", up);

  return {
    setProgress(value: number) {
      if (value === progress) return;
      progress = value;
      request();
    },
    /** Garde un niveau visible et efface les autres. `null` les montre tous. */
    isolate(active: number | null) {
      for (const { material, lift, opacity } of materials) {
        const on = active === null || active === lift;
        material.opacity = on ? opacity : 0.07;
        material.depthWrite = on && opacity === 1;
      }
      request();
    },
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      container.removeEventListener("pointerdown", down);
      container.removeEventListener("pointermove", move);
      container.removeEventListener("pointerup", up);
      container.removeEventListener("pointercancel", up);
      for (const { material } of materials) material.dispose();
      for (const floor of floors) for (const mesh of floor.children) (mesh as Mesh).geometry.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
