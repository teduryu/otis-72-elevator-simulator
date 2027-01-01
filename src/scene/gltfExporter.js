/**
 * Phase 6 Browser-Native glTF 2.0 (.glb) Exporter for the Otis #72 Machine & Complete System.
 * Dynamically loads GLTFExporter on demand so optional export never blocks initial 3D scene boot.
 */
export async function exportObjectToGlb(object3D, filename = 'otis-72-elevator.glb') {
  let GLTFExporter;
  try {
    ({ GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js'));
  } catch (err) {
    throw new Error(`3D書き出しモジュール (GLTFExporter) の読み込みに失敗しました: ${err?.message || err}`);
  }
  return new Promise((resolve, reject) => {
    try {
      const exporter = new GLTFExporter();
      exporter.parse(
        object3D,
        (result) => {
          try {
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
              reject(new Error('GLTFExporter からバイナリ ArrayBuffer を取得できませんでした'));
            }
          } catch (dlErr) {
            reject(new Error(`.GLB ファイルのダウンロードに失敗しました: ${dlErr?.message || dlErr}`));
          }
        },
        (err) => reject(new Error(`.GLB 変換中にエラーが発生しました: ${err?.message || err}`)),
        { binary: true, onlyVisible: true }
      );
    } catch (syncErr) {
      reject(new Error(`.GLB 書き出しの初期化に失敗しました: ${syncErr?.message || syncErr}`));
    }
  });
}
