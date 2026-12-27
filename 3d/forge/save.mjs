import { Document, NodeIO } from "@gltf-transform/core";
import { EXTMeshoptCompression, KHRMeshQuantization } from "@gltf-transform/extensions";
import { quantize, reorder } from "@gltf-transform/functions";
import { MeshoptEncoder } from "meshoptimizer";
await MeshoptEncoder.ready;

// One file per thing, one node per part. _LOOK is role, open sky, wear.
export async function save(file, parts) {
  const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene(), v = (type, array, n) => doc.createAccessor().setType(type).setArray(array).setNormalized(!!n).setBuffer(buf);
  let tris = 0;
  for (const p of parts) {
    const g = p.geometry(), n = g.attributes.position.count, look = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) { look[i * 4] = g.attributes.look.getX(i); look[i * 4 + 1] = Math.round(g.attributes.look.getY(i) * 255); look[i * 4 + 2] = Math.round(g.attributes.look.getZ(i) * 255); }
    const prim = doc.createPrimitive().setAttribute("POSITION", v("VEC3", new Float32Array(g.attributes.position.array))).setAttribute("NORMAL", v("VEC3", new Float32Array(g.attributes.normal.array)))
      .setAttribute("_LOOK", v("VEC4", look)).setIndices(v("SCALAR", n > 65535 ? new Uint32Array(g.index.array) : new Uint16Array(g.index.array)));
    scene.addChild(doc.createNode(p.name).setMesh(doc.createMesh(p.name).addPrimitive(prim)));
    tris += g.index.count / 3;
  }
  await doc.transform(reorder({ encoder: MeshoptEncoder }), quantize({ quantizePosition: 13, quantizeNormal: 8, pattern: /^(POSITION|NORMAL)$/ }));
  doc.createExtension(KHRMeshQuantization).setRequired(true);
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  const bytes = await new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ "meshopt.encoder": MeshoptEncoder }).writeBinary(doc);
  (await import("node:fs")).writeFileSync(file, bytes);
  console.log(file.split("/").pop(), Math.round(tris), "triangles", (bytes.length / 1024).toFixed(0) + " KB");
}
