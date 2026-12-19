import React, { useState, useEffect, useRef } from 'react';
import { GoogleGenAI, Chat } from "@google/genai";
import type { View } from '../App';
import PageHeader from '../components/PageHeader';
import { ArrowRightIcon, SpeakerIcon, MicrophoneIcon } from '../components/icons';
import { useTranslation } from '../hooks/useTranslation';
import { textToSpeech } from '../services/geminiService';
import { playPcmAudio } from '../services/audioService';
import { useLanguage } from '../contexts/LanguageContext';

interface ChatPageProps {
  navigateTo: (view: View) => void;
}

interface Message {
    role: 'user' | 'model';
    text: string;
}

const availableVoices = [
  { id: 'vindemiatrix', nameKey: 'voice_name_vindemiatrix' as const },
  { id: 'puck', nameKey: 'voice_name_puck' as const },
  { id: 'kore', nameKey: 'voice_name_kore' as const },
];
const VOICE_STORAGE_KEY = 'breed_ai_voice_preference';
const geminiApiKey = process.env.GEMINI_API_KEY || '';

const ChatPage: React.FC<ChatPageProps> = ({ navigateTo }) => {
    const t = useTranslation();
    const { language } = useLanguage();
    const [chat, setChat] = useState<Chat | null>(null);
    const [messages, setMessages] = useState<Message[]>([]);
    const [userInput, setUserInput] = useState('');
    const [isLoading, setIsLoading] = useState(true);
    const [playingMessageIndex, setPlayingMessageIndex] = useState<number | null>(null);
    const [selectedVoice, setSelectedVoice] = useState<string>(() => {
        return localStorage.getItem(VOICE_STORAGE_KEY) || 'vindemiatrix'; // Default to vindemiatrix
    });
    const [isListening, setIsListening] = useState(false);
    const recognitionRef = useRef<any>(null);
    const messagesEndRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const initializeChat = async () => {
            if (!geminiApiKey) {
                setMessages([
                    {
                        role: 'model',
                        text: 'Gemini API key is not configured yet. Add GEMINI_API_KEY=your_key to the project’s .env.local file, then restart the development server.'
                    }
                ]);
                setIsLoading(false);
                return;
            }

            try {
                const ai = new GoogleGenAI({ apiKey: geminiApiKey });
                const chatSession = ai.chats.create({
                    model: 'gemini-2.5-flash',
                    config: {
                        systemInstruction: "You are an expert AI assistant for Indian livestock, specializing in cattle and buffalo breeds. Your name is Resqra Vision Assistant. You provide helpful and concise information to farmers and field workers. Answer questions about breed identification, characteristics, health, and best practices. Communicate in a friendly and supportive tone.",
                    },
                });
                setChat(chatSession);

                setMessages([
                    { role: 'model', text: "Hello! I'm your Resqra Vision assistant. How can I help you today with your cattle or buffalo questions?" }
                ]);
            } catch (error) {
                console.error("Failed to initialize AI Chat:", error);
                setMessages([
                    { role: 'model', text: "Sorry, I'm having trouble connecting right now. Please try again later." }
                ]);
            } finally {
                setIsLoading(false);
            }
        };
        initializeChat();
    }, []);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages]);

    useEffect(() => {
        localStorage.setItem(VOICE_STORAGE_KEY, selectedVoice);
    }, [selectedVoice]);

    const handleSendMessage = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!userInput.trim() || isLoading || !chat) return;

        const userMessage: Message = { role: 'user', text: userInput };
        setMessages(prev => [...prev, userMessage]);
        setUserInput('');
        setIsLoading(true);

        try {
            const result = await chat.sendMessage({ message: userMessage.text });
            const modelMessage: Message = { role: 'model', text: result.text };
            setMessages(prev => [...prev, modelMessage]);
        } catch (error) {
            console.error("AI chat error:", error);
            const errorMessage: Message = { role: 'model', text: "I'm sorry, I encountered an error. Could you please rephrase your question?" };
            setMessages(prev => [...prev, errorMessage]);
        } finally {
            setIsLoading(false);
        }
    };

    const handlePlayAudio = async (text: string, index: number) => {
        if (playingMessageIndex !== null) return;
        setPlayingMessageIndex(index);
        try {
            const audioData = await textToSpeech(text, selectedVoice);
            await playPcmAudio(audioData);
        } catch (error) {
            console.error("TTS Error:", error);
            alert("Sorry, could not play audio at this time.");
        } finally {
            setPlayingMessageIndex(null);
        }
    };
    
    const handleToggleListening = () => {
        const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
        if (!SpeechRecognition) {
          alert(t('voice_recognition_not_supported'));
          return;
        }
        
        if (recognitionRef.current) {
          recognitionRef.current.stop();
          return;
        }

        const recognition = new SpeechRecognition();
        
        const langTagMap: { [key: string]: string } = {
            en: 'en-US', hi: 'hi-IN', bn: 'bn-IN', te: 'te-IN',
            mr: 'mr-IN', ta: 'ta-IN', gu: 'gu-IN', kn: 'kn-IN', pa: 'pa-IN'
        };
        recognition.lang = langTagMap[language] || 'en-US';
        
        recognition.interimResults = true;
        recognition.continuous = false;
        recognitionRef.current = recognition;

        recognition.onstart = () => {
            setIsListening(true);
            setUserInput('');
        };
        recognition.onend = () => {
            setIsListening(false);
            recognitionRef.current = null;
        };
        recognition.onerror = (event: any) => {
            console.error("Speech recognition error:", event.error);
            // onend will fire automatically after an error, handling state cleanup.
        };
        recognition.onresult = (event: any) => {
            const transcript = Array.from(event.results)
              .map(result => result[0])
              .map(result => result.transcript)
              .join('');
            setUserInput(transcript);
        };

        recognition.start();
    };

    return (
        <div className="min-h-screen flex flex-col">
            <PageHeader navigateTo={navigateTo} />
            <div className="flex-1 flex flex-col container mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full">
                <div className="max-w-3xl mx-auto w-full flex flex-col flex-1">
                    <div className="text-center mb-8">
                        <h2 className="text-3xl font-bold text-contrast-100">{t('chat_title')}</h2>
                        <p className="text-contrast-300 mt-1">{t('chat_desc')}</p>
                        
                        <div className="mt-4 max-w-xs mx-auto">
                            <label htmlFor="voice-select" className="block text-sm font-medium text-contrast-200 mb-1">{t('select_voice_label')}</label>
                            <select
                                id="voice-select"
                                value={selectedVoice}
                                onChange={(e) => setSelectedVoice(e.target.value)}
                                className="w-full p-2 border border-base-400/50 bg-base-200/50 rounded-md focus:ring-2 focus:ring-brand-primary outline-none"
                            >
                                {availableVoices.map(voice => (
                                    <option key={voice.id} value={voice.id}>
                                        {t(voice.nameKey)}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>
                    
                    <div className="flex-1 bg-base-100/80 backdrop-blur-lg border border-base-400/20 rounded-2xl shadow-xl flex flex-col overflow-hidden">
                        <div className="flex-1 p-6 space-y-4 overflow-y-auto">
                            {messages.map((msg, index) => (
                                <div key={index} className={`flex items-end gap-2 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                                    {msg.role === 'model' && (
                                        <button 
                                            onClick={() => handlePlayAudio(msg.text, index)} 
                                            disabled={playingMessageIndex !== null}
                                            className="p-1.5 rounded-full hover:bg-base-400/50 disabled:opacity-50 transition-colors"
                                            aria-label="Read message aloud"
                                        >
                                            <SpeakerIcon className={`w-5 h-5 ${playingMessageIndex === index ? 'text-brand-primary animate-pulse' : 'text-contrast-300'}`} />
                                        </button>
                                    )}
                                    <div className={`max-w-md p-3 rounded-xl whitespace-pre-wrap ${
                                        msg.role === 'user' 
                                            ? 'bg-brand-primary text-white' 
                                            : 'bg-base-300 text-contrast-200'
                                    }`}>
                                        {msg.text}
                                    </div>
                                </div>
                            ))}
                            {isLoading && messages.length > 0 && (
                                <div className="flex justify-start">
                                    <div className="max-w-md p-3 rounded-xl bg-base-300 text-contrast-200">
                                        <div className="flex items-center space-x-2">
                                            <div className="w-2 h-2 bg-contrast-300 rounded-full animate-pulse"></div>
                                            <div className="w-2 h-2 bg-contrast-300 rounded-full animate-pulse [animation-delay:0.2s]"></div>
                                            <div className="w-2 h-2 bg-contrast-300 rounded-full animate-pulse [animation-delay:0.4s]"></div>
                                        </div>
                                    </div>
                                </div>
                            )}
                            <div ref={messagesEndRef} />
                        </div>
                        <div className="p-4 bg-base-200/50 border-t border-base-400/20">
                            <form onSubmit={handleSendMessage} className="flex items-center gap-4">
                                <div className="relative flex-1">
                                    <input
                                        type="text"
                                        value={userInput}
                                        onChange={(e) => setUserInput(e.target.value)}
                                        placeholder={t('chat_placeholder')}
                                        disabled={isLoading}
                                        className="w-full p-3 pr-12 border border-base-400/50 bg-base-100/80 rounded-lg focus:ring-2 focus:ring-brand-primary outline-none disabled:opacity-70"
                                        aria-label="Chat input"
                                    />
                                    <div className="absolute inset-y-0 right-0 pr-3 flex items-center">
                                        <button
                                          type="button"
                                          onClick={handleToggleListening}
                                          disabled={isLoading}
                                          className="p-1 rounded-full hover:bg-base-300/50 focus:outline-none disabled:opacity-50"
                                          aria-label={t('voice_search_label')}
                                        >
                                          <MicrophoneIcon className={`w-6 h-6 transition-colors ${isListening ? 'text-red-500 animate-pulse' : 'text-contrast-300'}`} />
                                        </button>
                                    </div>
                                </div>
                                <button
                                    type="submit"
                                    disabled={!userInput.trim() || isLoading}
                                    className="p-3 bg-gradient-to-br from-brand-primary-dark to-brand-primary text-white rounded-lg shadow-md hover:shadow-lg focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-primary disabled:bg-gray-400 disabled:cursor-not-allowed disabled:shadow-none transform hover:-translate-y-0.5 transition-all duration-300"
                                    aria-label={t('chat_send_label')}
                                >
                                    <ArrowRightIcon className="w-6 h-6" />
                                </button>
                            </form>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ChatPage;
