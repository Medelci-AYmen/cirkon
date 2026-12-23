import { IFCSITE, IfcAPI, type FlatMesh } from "web-ifc";

/** Sommets d'un élément du BIM, avec sa couleur d'origine. */
export type ElementRange = {
  globalId: string | null;
  color: [number, number, number, number];
  start: number;
  count: number;
};
/** Triangles regroupés pour un affichage rapide. */
export type MeshGroup = {
  isSite: boolean;
  isTransparent: boolean;
  elements: ElementRange[];
  positions: Float32Array<ArrayBuffer>;
  normals: Float32Array<ArrayBuffer>;
  indices: Uint32Array<ArrayBuffer>;
};
export type WorkerReply = { groups: MeshGroup[] } | { error: true };

type Chunk = Pick<ElementRange, "globalId" | "color"> & {
  vertices: Float32Array;
  indices: Uint32Array;
  matrix: number[];
};
type Pending = Pick<MeshGroup, "isSite" | "isTransparent"> & { chunks: Chunk[] };

function merge({ isSite, isTransparent, chunks }: Pending): MeshGroup {
  const vertexCount = chunks.reduce((n, c) => n + c.vertices.length / 6, 0);
  const indexCount = chunks.reduce((n, c) => n + c.indices.length, 0);
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const indices = new Uint32Array(indexCount);
  const elements: ElementRange[] = [];
  let vertex = 0;
  let index = 0;
  for (const { vertices: v, indices: source, matrix: m, globalId, color } of chunks) {
    elements.push({ globalId, color, start: vertex, count: v.length / 6 });
    for (const value of source) indices[index++] = value + vertex;
    // Chaque sommet : position (3 valeurs) puis normale (3 valeurs).
    for (let i = 0; i < v.length; i += 6, vertex++) {
      for (let axis = 0; axis < 3; axis++) {
        const [a, b, c] = [m[axis], m[4 + axis], m[8 + axis]];
        positions[vertex * 3 + axis] =
          a * v[i] + b * v[i + 1] + c * v[i + 2] + m[12 + axis];
        normals[vertex * 3 + axis] = a * v[i + 3] + b * v[i + 4] + c * v[i + 5];
      }
    }
  }
  return { isSite, isTransparent, elements, positions, normals, indices };
}

async function read(file: File): Promise<MeshGroup[]> {
  const api = new IfcAPI();
  const wasm = new URL("web-ifc/web-ifc.wasm", import.meta.url).href;
  await api.Init(() => wasm, true);
  const model = api.OpenModel(new Uint8Array(await file.arrayBuffer()), {
    COORDINATE_TO_ORIGIN: true,
  });
  const pending = new Map<string, Pending>();
  api.StreamAllMeshes(model, (mesh: FlatMesh) => {
    const isSite = api.GetLineType(model, mesh.expressID) === IFCSITE;
    const globalId: string | null =
      api.GetLine(model, mesh.expressID)?.GlobalId?.value ?? null;
    for (let i = 0; i < mesh.geometries.size(); i++) {
      const placed = mesh.geometries.get(i);
      const { x, y, z, w } = placed.color;
      const isTransparent = w < 1;
      const key = `${isSite}-${isTransparent}`;
      let group = pending.get(key);
      if (!group) {
        group = { isSite, isTransparent, chunks: [] };
        pending.set(key, group);
      }
      const geometry = api.GetGeometry(model, placed.geometryExpressID);
      group.chunks.push({
        globalId,
        color: [x, y, z, w],
        vertices: api
          .GetVertexArray(geometry.GetVertexData(), geometry.GetVertexDataSize())
          .slice(),
        indices: api
          .GetIndexArray(geometry.GetIndexData(), geometry.GetIndexDataSize())
          .slice(),
        matrix: placed.flatTransformation,
      });
      geometry.delete();
    }
  });
  api.CloseModel(model);
  return [...pending.values()].map(merge).filter((g) => g.indices.length > 0);
}

self.onmessage = async ({ data }: MessageEvent<File>) => {
  let reply: WorkerReply;
  try {
    reply = { groups: await read(data) };
  } catch (error) {
    console.warn("Lecture 3D impossible", error);
    reply = { error: true };
  }
  const buffers =
    "groups" in reply
      ? reply.groups.flatMap((g) => [
          g.positions.buffer,
          g.normals.buffer,
          g.indices.buffer,
        ])
      : [];
  self.postMessage(reply, { transfer: buffers });
};
