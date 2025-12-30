
import React, { useState, useEffect, useRef } from 'react';
import { NewsArticle } from '../types';
import { geminiService } from '../services/gemini';

interface ArticleModalProps {
  article: NewsArticle | null;
  onClose: () => void;
  onArticleSelect?: (article: NewsArticle) => void;
}

const ArticleModal: React.FC<ArticleModalProps> = ({ article, onClose, onArticleSelect }) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);
  const [relatedArticles, setRelatedArticles] = useState<NewsArticle[]>([]);
  const [isFetchingRelated, setIsFetchingRelated] = useState(false);
  
  const audioContextRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (article) {
      fetchRelated();
      stopAudio();
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }
    return () => stopAudio();
  }, [article?.id]);

  const fetchRelated = async () => {
    if (!article) return;
    setIsFetchingRelated(true);
    try {
      const related = await geminiService.fetchRelatedArticles(article);
      setRelatedArticles(related);
    } catch (err) {
      console.error("Failed to fetch related articles:", err);
    } finally {
      setIsFetchingRelated(false);
    }
  };

  const stopAudio = () => {
    if (sourceRef.current) {
      sourceRef.current.stop();
      sourceRef.current = null;
    }
    setIsPlaying(false);
  };

  const decodeAudioData = async (
    data: Uint8Array,
    ctx: AudioContext,
    sampleRate: number,
    numChannels: number,
  ): Promise<AudioBuffer> => {
    const dataInt16 = new Int16Array(data.buffer);
    const frameCount = dataInt16.length / numChannels;
    const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

    for (let channel = 0; channel < numChannels; channel++) {
      const channelData = buffer.getChannelData(channel);
      for (let i = 0; i < frameCount; i++) {
        channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
      }
    }
    return buffer;
  };

  const handleListen = async () => {
    if (isPlaying) {
      stopAudio();
      return;
    }

    setIsLoadingAudio(true);
    const audioBytes = await geminiService.generateSpeech(article?.summary + ". " + (article?.content || ""));
    setIsLoadingAudio(false);

    if (audioBytes) {
      if (!audioContextRef.current) {
        audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
      }
      
      const ctx = audioContextRef.current;
      const buffer = await decodeAudioData(audioBytes, ctx, 24000, 1);
      
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.onended = () => setIsPlaying(false);
      
      sourceRef.current = source;
      source.start();
      setIsPlaying(true);
    }
  };

  if (!article) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-sm">
      <div className="relative bg-neutral-900 border border-neutral-800 rounded-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col shadow-2xl">
        <button 
          onClick={onClose}
          className="absolute top-4 right-4 z-20 p-2 bg-black/50 hover:bg-black/70 rounded-full text-white transition-colors border border-white/10"
        >
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>

        <div ref={scrollContainerRef} className="overflow-y-auto p-0 scroll-smooth">
          <div className="h-64 md:h-96 relative">
            <img src={article.imageUrl} className="w-full h-full object-cover" alt="" />
            <div className="absolute inset-0 bg-gradient-to-t from-neutral-900 via-transparent to-transparent"></div>
            <div className="absolute bottom-6 left-6 right-6">
              <span className="px-3 py-1 bg-red-600 text-white text-xs font-bold uppercase rounded mb-4 inline-block shadow-lg">
                {article.category}
              </span>
              <h1 className="text-2xl md:text-4xl font-bold text-white serif leading-tight">
                {article.title}
              </h1>
            </div>
          </div>

          <div className="p-6 md:p-10">
            <div className="flex flex-wrap items-center gap-4 mb-8">
              <div className="flex items-center gap-2 text-neutral-400 text-sm">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                {new Date(article.timestamp).toLocaleString()}
              </div>
              
              <button 
                onClick={handleListen}
                disabled={isLoadingAudio}
                className={`flex items-center gap-2 px-4 py-2 rounded-full font-bold text-sm tracking-tight transition-all shadow-md ${
                  isPlaying 
                    ? 'bg-red-600 text-white animate-pulse' 
                    : 'bg-white text-black hover:bg-neutral-200'
                } disabled:opacity-50`}
              >
                {isLoadingAudio ? (
                  <>
                    <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin"></div>
                    Synthesizing...
                  </>
                ) : isPlaying ? (
                  <>
                    <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                      <rect x="5" y="5" width="4" height="10" />
                      <rect x="11" y="5" width="4" height="10" />
                    </svg>
                    STOP BROADCAST
                  </>
                ) : (
                  <>
                    <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                      <path d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" />
                    </svg>
                    AI BROADCAST
                  </>
                )}
              </button>

              <a 
                href={article.sourceUrl} 
                target="_blank" 
                rel="noopener noreferrer"
                className="flex items-center gap-2 px-4 py-2 rounded-full bg-neutral-800 text-neutral-300 hover:bg-neutral-700 transition-all text-xs font-bold uppercase tracking-wider"
              >
                Source URL
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                </svg>
              </a>
            </div>

            <div className="space-y-8">
              <div className="bg-neutral-800/40 border border-neutral-700/50 p-6 rounded-xl relative overflow-hidden">
                <div className="absolute top-0 right-0 w-32 h-32 bg-red-600/5 blur-[80px] -mr-16 -mt-16"></div>
                <h2 className="text-red-500 text-[10px] font-black uppercase tracking-[0.2em] mb-3">AI Quick Summary</h2>
                <p className="text-xl text-neutral-200 leading-relaxed font-medium italic serif">
                  "{article.summary}"
                </p>
              </div>

              <div className="prose prose-invert max-w-none">
                <h2 className="text-xl font-bold mb-6 text-white uppercase tracking-tight flex items-center gap-3">
                  <span className="w-8 h-px bg-red-600"></span>
                  Editorial Insight
                </h2>
                <div className="text-neutral-400 leading-relaxed space-y-4 text-base">
                  {article.content?.split('\n').map((para, i) => (
                    <p key={i}>{para}</p>
                  ))}
                </div>
              </div>

              {/* Related Articles Section */}
              <div className="mt-16 pt-10 border-t border-neutral-800">
                <h3 className="text-white text-xs font-black uppercase tracking-[0.3em] mb-8 text-center flex items-center justify-center gap-6">
                  <span className="h-px flex-grow bg-neutral-800"></span>
                  Related Insights
                  <span className="h-px flex-grow bg-neutral-800"></span>
                </h3>

                {isFetchingRelated ? (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {[1, 2, 3].map(i => (
                      <div key={i} className="animate-pulse flex flex-col gap-4">
                        <div className="h-32 bg-neutral-800 rounded-xl"></div>
                        <div className="h-4 bg-neutral-800 w-3/4 rounded"></div>
                        <div className="h-4 bg-neutral-800 w-1/2 rounded"></div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
                    {relatedArticles.map((rel) => (
                      <div 
                        key={rel.id} 
                        onClick={() => onArticleSelect?.(rel)}
                        className="group cursor-pointer flex flex-col gap-3 p-3 rounded-xl border border-transparent hover:border-neutral-700 hover:bg-neutral-800/30 transition-all duration-300"
                      >
                        <div className="relative h-28 overflow-hidden rounded-lg bg-neutral-800 shadow-lg">
                          <img 
                            src={rel.imageUrl} 
                            className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" 
                            alt="" 
                          />
                          <div className="absolute top-2 left-2 px-1.5 py-0.5 bg-red-600/90 text-white text-[8px] font-black uppercase rounded">
                            {rel.category}
                          </div>
                        </div>
                        <h4 className="text-xs font-bold text-neutral-200 line-clamp-2 leading-snug group-hover:text-red-400 transition-colors">
                          {rel.title}
                        </h4>
                        <span className="text-[9px] text-neutral-500 font-bold uppercase mt-auto tracking-wider">
                          {new Date(rel.timestamp).toLocaleDateString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ArticleModal;
