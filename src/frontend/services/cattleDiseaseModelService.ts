import { loadAndCompile, loadLiteRt, Tensor, type CompiledModel } from '@litertjs/core';

const MODEL_PATH = '/models/disease_classifier/cattlecare_v1.tflite';
const LABELS_PATH = '/models/disease_classifier/labels.txt';
const LITERT_WASM_PATH = '/litert-wasm/litert_wasm_internal.js';
const INPUT_SIZE = 224;
const LOW_CONFIDENCE_THRESHOLD = 0.6;

export interface DiseasePrediction {
  label: string;
  confidence: number;
}

export interface CattleDiseaseResult {
  topPrediction: DiseasePrediction;
  predictions: DiseasePrediction[];
  uncertain: boolean;
}

let runtimePromise: Promise<void> | null = null;
let modelPromise: Promise<CompiledModel> | null = null;
let labelsPromise: Promise<string[]> | null = null;

const loadLabels = async (): Promise<string[]> => {
  if (!labelsPromise) {
    labelsPromise = fetch(LABELS_PATH)
      .then(async (response) => {
        if (!response.ok) throw new Error(`Could not load disease model labels (${response.status}).`);
        const labels = (await response.text()).split(/\r?\n/).map((label) => label.trim()).filter(Boolean);
        if (labels.length !== 4) throw new Error('Expected four labels for the cattle disease model.');
        return labels;
      })
      .catch((error) => {
        labelsPromise = null;
        throw error;
      });
  }
  return labelsPromise;
};

const loadModel = async (): Promise<CompiledModel> => {
  if (!runtimePromise) {
    runtimePromise = loadLiteRt(LITERT_WASM_PATH)
      .then(() => undefined)
      .catch((error) => {
        runtimePromise = null;
        throw error;
      });
  }
  await runtimePromise;

  if (!modelPromise) {
    modelPromise = loadAndCompile(MODEL_PATH, { accelerator: 'wasm' }).catch((error) => {
      modelPromise = null;
      throw new Error(`Could not load the cattle disease model: ${error instanceof Error ? error.message : String(error)}`);
    });
  }
  return modelPromise;
};

const loadImage = (file: File): Promise<HTMLImageElement> => new Promise((resolve, reject) => {
  const image = new Image();
  const objectUrl = URL.createObjectURL(file);
  image.onload = () => {
    URL.revokeObjectURL(objectUrl);
    resolve(image);
  };
  image.onerror = () => {
    URL.revokeObjectURL(objectUrl);
    reject(new Error('Could not read this image. Try a JPG or PNG photo.'));
  };
  image.src = objectUrl;
});

const preprocessImage = async (file: File, width: number, height: number, channelsFirst: boolean): Promise<Float32Array> => {
  const image = await loadImage(file);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Your browser could not prepare this image for analysis.');

  context.drawImage(image, 0, 0, width, height);
  const pixels = context.getImageData(0, 0, width, height).data;
  const rgb = new Float32Array(width * height * 3);
  const planeSize = width * height;
  for (let pixel = 0; pixel < planeSize; pixel++) {
    const source = pixel * 4;
    if (channelsFirst) {
      rgb[pixel] = pixels[source];
      rgb[planeSize + pixel] = pixels[source + 1];
      rgb[planeSize * 2 + pixel] = pixels[source + 2];
    } else {
      const target = pixel * 3;
      rgb[target] = pixels[source];
      rgb[target + 1] = pixels[source + 1];
      rgb[target + 2] = pixels[source + 2];
    }
  }
  return rgb;
};

export const classifyCattleDisease = async (file: File): Promise<CattleDiseaseResult> => {
  if (!file.type.startsWith('image/')) throw new Error('Please choose a valid image file.');

  const [model, labels] = await Promise.all([loadModel(), loadLabels()]);
  const inputDetails = model.getInputDetails()[0];
  const shape = inputDetails ? Array.from(inputDetails.shape, Number) : [];
  // A leading -1 is the conventional dynamic batch dimension; this classifier
  // processes one image at a time, so concretize it to a batch of one.
  const tensorShape = shape[0] === -1 ? [1, ...shape.slice(1)] : shape;
  const channelsFirst = tensorShape.length === 4 && tensorShape[1] === 3;
  const channelsLast = tensorShape.length === 4 && tensorShape[3] === 3;
  const height = channelsFirst ? tensorShape[2] : tensorShape[1];
  const width = channelsFirst ? tensorShape[3] : tensorShape[2];
  if (tensorShape.length !== 4 || tensorShape[0] !== 1 || (!channelsFirst && !channelsLast) || !Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    throw new Error(`Unsupported disease model input shape: [${shape.join(', ')}]. Expected [1, height, width, 3] or [1, 3, height, width].`);
  }
  const pixels = await preprocessImage(file, width, height, channelsFirst);

  // Keep the model's declared dynamic dimension in the Tensor descriptor;
  // LiteRT validates the descriptor against the signature before accepting data.
  const input = new Tensor(pixels, shape);
  let outputs: Tensor[] = [];
  try {
    outputs = await model.run(input);
    if (!outputs.length) throw new Error('The disease model returned no predictions.');
    const scores = Array.from(await outputs[0].data() as Float32Array);
    if (scores.length !== labels.length || scores.some((score) => !Number.isFinite(score))) {
      throw new Error('The disease model returned invalid scores.');
    }

    // The published model outputs softmax scores. Normalize defensively so the
    // values still display as percentages if the export is slightly uncalibrated.
    const total = scores.reduce((sum, score) => sum + Math.max(0, score), 0);
    if (total <= 0) throw new Error('The disease model returned empty scores.');
    const predictions = scores
      .map((score, index) => ({ label: labels[index], confidence: Math.max(0, score) / total }))
      .sort((a, b) => b.confidence - a.confidence);
    return {
      topPrediction: predictions[0],
      predictions,
      uncertain: predictions[0].confidence < LOW_CONFIDENCE_THRESHOLD,
    };
  } finally {
    input.delete();
    outputs.forEach((output) => output.delete());
  }
};
