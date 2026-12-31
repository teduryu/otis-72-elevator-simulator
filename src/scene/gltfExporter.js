/**
 * Phase 6 Browser-Native glTF 2.0 (.glb) Exporter for the Otis #72 Machine & Complete System.
 * Dynamically loads GLTFExporter on demand so optional export never blocks initial 3D scene boot.
 */
export async function exportObjectToGlb(object3D, filename = 'otis-72-elevator.glb') {
  const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
  return new Promise((resolve, reject) => {
    const exporter = new GLTFExporter();
    exporter.parse(
      object3D,
      (result) => {
        if (result instanceof ArrayBuffer) {
          const blob = new Blob([result], { type: 'model/gltf-binary' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          resolve({ filename, bytes: result.byteLength });
        } else {
          reject(new Error('Expected binary ArrayBuffer from GLTFExporter'));
        }
      },
      (err) => reject(err),
      { binary: true, onlyVisible: true }
    );
  });
}
