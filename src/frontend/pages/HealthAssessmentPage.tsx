import React, { useState, useCallback } from 'react';
import type { View } from '../App';
import PageHeader from '../components/PageHeader';
import { ImageCapture } from '../components/ImageCapture';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { AlertTriangleIcon, InfoIcon, RefreshCwIcon } from '../components/icons';
import { classifyCattleDisease, type CattleDiseaseResult } from '../services/cattleDiseaseModelService';
import { useTranslation } from '../hooks/useTranslation';

type HealthAssessmentResult = CattleDiseaseResult;

interface HealthAssessmentPageProps {
  navigateTo: (view: View) => void;
  initialImage?: File | null;
}

const HealthAssessmentPage: React.FC<HealthAssessmentPageProps> = ({ navigateTo, initialImage = null }) => {
  const t = useTranslation();
  const [capturedImage, setCapturedImage] = useState<File | null>(initialImage);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [assessmentResult, setAssessmentResult] = useState<HealthAssessmentResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [analysisStage, setAnalysisStage] = useState<string>('waiting');

  const handleCapture = (file: File) => {
    setCapturedImage(file);
    setError(null);
  };

  const analyzeHealth = useCallback(async () => {
    if (!capturedImage) return;

    setIsAnalyzing(true);
    setError(null);
    setAnalysisStage('preprocessing');

    try {
      // Run the downloaded disease classifier locally in the browser.
      setAnalysisStage('health_analysis');
      const healthResult = await classifyCattleDisease(capturedImage);
      console.log('✅ Health assessment completed:', healthResult);

      setAssessmentResult(healthResult);

      console.log('✅ Health assessment completed successfully');

    } catch (err) {
      console.error('❌ Health assessment failed:', err);
      setError(err instanceof Error ? err.message : 'Health assessment failed. Please try again.');
    } finally {
      setIsAnalyzing(false);
      setAnalysisStage('waiting');
    }
  }, [capturedImage]);

  const handleReset = () => {
    setCapturedImage(null);
    setAssessmentResult(null);
    setError(null);
  };

  const formatDiseaseLabel = (label: string) => ({
    FMD: 'Foot-and-Mouth Disease (FMD)',
    Healthy_Cow: 'Healthy class',
    LSD: 'Lumpy Skin Disease (LSD)',
    Mastitis: 'Mastitis',
  }[label] || label.replaceAll('_', ' '));

  const getRecommendations = (label: string) => ({
    FMD: [
      'Contact a veterinarian or local animal-health worker promptly for an examination.',
      'Keep this animal separate from other livestock and limit movement while you seek advice.',
      'Use separate feed and water containers; clean footwear and equipment before visiting other animals.',
      'Do not give medicines without veterinary direction.'
    ],
    LSD: [
      'Contact a veterinarian or local animal-health worker for an examination and next steps.',
      'Keep the animal separate where practical and avoid sharing equipment until advised.',
      'Check for new skin nodules, fever, reduced appetite, or worsening condition and report them.',
      'Do not apply chemicals or give medicines unless a veterinarian recommends them.'
    ],
    Mastitis: [
      'Ask a veterinarian to examine the udder and milk; prompt assessment can help protect the animal.',
      'Keep milking equipment clean and use good hand hygiene.',
      'Follow veterinary advice on milk handling and any withdrawal period.',
      'Do not start antibiotics or other treatment without veterinary direction.'
    ],
    Healthy_Cow: [
      'The model leaned toward its healthy class, but this image check cannot rule out illness.',
      'Continue normal observation of appetite, behavior, temperature, udder, and milk.',
      'Keep routine vaccination, parasite control, and veterinary checkups up to date.'
    ],
  }[label] || [
    'Contact a veterinarian for advice based on the animal’s symptoms and history.',
    'Monitor appetite, behavior, temperature, and any visible changes.',
    'Do not give medicines without veterinary direction.'
  ]);

  if (assessmentResult) {
    return (
      <div className="min-h-screen">
        <PageHeader navigateTo={navigateTo} />
        <div className="container mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="max-w-4xl mx-auto">
            <div className="text-center mb-8">
              <h2 className="text-3xl font-bold text-contrast-100">🩺 Disease Model Results</h2>
              <p className="text-contrast-300 mt-1">On-device image classification</p>
            </div>

            <div className="bg-base-100/80 backdrop-blur-lg border border-base-400/20 p-6 rounded-2xl shadow-xl mb-8">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
                <h3 className="text-2xl font-bold text-contrast-100">
                  {formatDiseaseLabel(assessmentResult.topPrediction.label)}
                </h3>
                <span className={`self-start px-4 py-2 rounded-full text-sm font-semibold ${assessmentResult.uncertain ? 'bg-yellow-100 text-yellow-900' : 'bg-blue-100 text-blue-900'}`}>
                  {assessmentResult.uncertain ? 'LOW MODEL CONFIDENCE' : 'TOP MODEL CLASS'}
                </span>
              </div>
              <p className="text-contrast-200">Model score: {(assessmentResult.topPrediction.confidence * 100).toFixed(1)}%</p>
              <p className="text-sm text-contrast-300 mt-2">This is the model’s confidence score, not the probability that the animal has the disease.</p>
            </div>

            <div className="bg-amber-50 border border-amber-200 p-4 rounded-xl mb-8 text-sm text-amber-900">
              This model only distinguishes FMD, healthy, LSD, and mastitis. It cannot identify other conditions or reject non-cattle images, and it is not a veterinary diagnosis. Contact a veterinarian if the animal appears unwell, regardless of this result.
            </div>

            <div className="bg-emerald-50 border border-emerald-200 p-6 rounded-2xl shadow-sm mb-8">
              <h3 className="text-lg font-bold text-emerald-950 mb-3">Recommended next steps</h3>
              {assessmentResult.uncertain && (
                <p className="text-sm font-semibold text-amber-900 bg-amber-100 border border-amber-200 rounded-lg p-3 mb-4">
                  The model is uncertain. Treat this result as a screening hint and ask a veterinarian to confirm it.
                </p>
              )}
              <ul className="list-disc pl-5 space-y-2 text-sm text-emerald-950">
                {getRecommendations(assessmentResult.topPrediction.label).map((recommendation) => (
                  <li key={recommendation}>{recommendation}</li>
                ))}
              </ul>
            </div>

            <div className="bg-base-100/80 backdrop-blur-lg border border-base-400/20 p-6 rounded-2xl shadow-lg mb-8">
              <h3 className="text-lg font-bold text-contrast-100 mb-4 flex items-center">
                <InfoIcon className="w-5 h-5 text-blue-600 mr-2" />
                Other model scores
              </h3>
              <div className="space-y-3">
                {assessmentResult.predictions.map((prediction) => (
                  <div key={prediction.label} className="flex items-center justify-between gap-4 text-sm text-contrast-200">
                    <span>{formatDiseaseLabel(prediction.label)}</span>
                    <span>{(prediction.confidence * 100).toFixed(1)}%</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row gap-4">
              <button
                onClick={handleReset}
                className="flex-1 flex items-center justify-center bg-gradient-to-br from-brand-primary to-brand-primary-light text-white font-bold py-3 px-6 rounded-lg shadow-lg hover:shadow-xl focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-primary transform hover:-translate-y-0.5 transition-all duration-300"
              >
                <RefreshCwIcon className="w-5 h-5 mr-2" />
                Assess Another Animal
              </button>
              <button
                onClick={() => navigateTo('chat')}
                className="flex-1 bg-gradient-to-br from-brand-secondary to-slate-600 text-white font-bold py-3 px-6 rounded-lg shadow-lg hover:shadow-xl focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-secondary transform hover:-translate-y-0.5 transition-all duration-300"
              >
                Ask Vet for Advice
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <PageHeader navigateTo={navigateTo} />
      <div className="container mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="max-w-2xl mx-auto">
          <div className="text-center mb-8">
            <h2 className="text-3xl font-bold text-contrast-100">🩺 Health Assessment</h2>
            <p className="text-contrast-300 mt-1">On-device cattle disease image classifier</p>
            <p className="text-contrast-300 text-sm">Model classes: FMD, healthy, LSD, mastitis</p>
          </div>

          {/* Instructions */}
          <div className="bg-blue-50 border border-blue-200 p-4 rounded-2xl mb-6">
            <div className="flex items-center mb-3">
              <InfoIcon className="w-5 h-5 text-blue-600 mr-2" />
              <h3 className="font-bold text-blue-900">Health Assessment Guidelines</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm text-blue-800">
              <div className="space-y-2">
                <div className="flex items-center">
                  <span className="mr-2">🩺</span>
                  <span><strong>Full Body View:</strong> Capture entire animal</span>
                </div>
                <div className="flex items-center">
                  <span className="mr-2">👁️</span>
                  <span><strong>Good Lighting:</strong> Natural daylight preferred</span>
                </div>
                <div className="flex items-center">
                  <span className="mr-2">📏</span>
                  <span><strong>Distance:</strong> 2-3 meters for safety</span>
                </div>
              </div>
              <div className="space-y-2">
                <div className="flex items-center">
                  <span className="mr-2">🔍</span>
                  <span><strong>Image:</strong> Clear photo of the affected area or animal</span>
                </div>
                <div className="flex items-center">
                  <span className="mr-2">⚡</span>
                  <span><strong>Processing:</strong> Runs locally in this browser</span>
                </div>
                <div className="flex items-center">
                  <span className="mr-2">📊</span>
                  <span><strong>Classes:</strong> FMD, healthy, LSD, mastitis</span>
                </div>
              </div>
            </div>
          </div>

          {/* Image Capture */}
          <div className="bg-base-100/80 backdrop-blur-lg border border-base-400/20 p-6 rounded-2xl shadow-xl mb-6">
            <ImageCapture 
              onCapture={handleCapture} 
              promptText="📸 Capture: Clear cattle photo for disease classification"
              initialFile={initialImage}
            />
          </div>

          {/* Analysis Section */}
          <div className="space-y-4">
            {/* Error Display */}
            {error && (
              <div className="bg-red-50 border border-red-200 p-4 rounded-lg">
                <div className="flex items-center">
                  <AlertTriangleIcon className="w-5 h-5 text-red-600 mr-2" />
                  <p className="text-red-800 font-semibold">Assessment Error</p>
                </div>
                <p className="text-red-700 text-sm mt-1">{error}</p>
              </div>
            )}

            {/* Loading State */}
            {isAnalyzing && (
              <div className="bg-base-100/80 backdrop-blur-lg border border-base-400/20 p-6 rounded-2xl shadow-xl text-center">
                <LoadingSpinner />
                <h3 className="text-lg font-bold text-contrast-100 mt-4">Analyzing Health...</h3>
                <p className="text-sm text-contrast-300 capitalize">
                  {analysisStage === 'preprocessing' && '🔄 Preparing image for the local model...'}
                  {analysisStage === 'health_analysis' && '🩺 Loading model and classifying image...'}
                </p>
                <div className="mt-4 w-full bg-base-300 rounded-full h-2">
                  <div className="bg-gradient-to-r from-blue-400 to-green-500 h-2 rounded-full animate-pulse" style={{
                    width: analysisStage === 'preprocessing' ? '25%' :
                           analysisStage === 'health_analysis' ? '90%' : '10%'
                  }}></div>
                </div>
              </div>
            )}

            {/* Analysis Button */}
            <button
              onClick={analyzeHealth}
              disabled={!capturedImage || isAnalyzing}
              className="w-full bg-gradient-to-br from-green-600 to-green-500 text-white font-bold py-4 px-6 rounded-lg shadow-lg hover:shadow-xl focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500 disabled:bg-gray-400 disabled:cursor-not-allowed disabled:shadow-none transform hover:-translate-y-0.5 transition-all duration-300 flex items-center justify-center"
            >
              {isAnalyzing ? (
                <>
                  <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white mr-3"></div>
                  Analyzing Health...
                </>
              ) : (
                <>
                  <span className="mr-2">🩺</span>
                  {capturedImage ? 'Start Health Assessment' : 'Capture Image First'}
                </>
              )}
            </button>

            {capturedImage && !isAnalyzing && (
              <p className="text-center text-sm text-contrast-300">
                  💡 First run downloads the local model runtime. Results cover four classes only and are not a veterinary diagnosis.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default HealthAssessmentPage;
