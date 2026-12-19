# Disease model source

- Model: `cattlecare_v1.tflite` from CattleCare AI
- Source repository: https://github.com/mayankgotmare15/CattleCare---Cattle-disease-detection
- Matching class order: `FMD`, `Healthy_Cow`, `LSD`, `Mastitis`
- Published input: float32 `[1, 224, 224, 3]`, RGB pixels in `[0, 255]`
- Published output: four class scores
- Downloaded on 2026-10-30

The upstream README describes the repository as educational/research material, but the upstream repository does not provide a separate model license file. Confirm permission before redistributing the model publicly. Its reported metrics are maintainer-reported and have not been independently verified here.

- Local compatibility adjustment: the input tensor's shape signature batch dimension was changed from dynamic (-1) to fixed (1), matching the model's declared input shape. LiteRT.js requires a concrete signature for this browser inference path.
