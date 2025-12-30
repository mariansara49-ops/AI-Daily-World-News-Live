
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { NewsArticle, NewsCategory } from './types';
import { geminiService } from './services/gemini';
import NewsCard from './components/NewsCard';
import ArticleModal from './components/ArticleModal';

const App: React.FC = () => {
  const [activeCategory, setActiveCategory] = useState<NewsCategory | 'SEARCH'>(NewsCategory.WORLD);
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedArticle, setSelectedArticle] = useState<NewsArticle | null>(null);
  const [tickerArticles, setTickerArticles] = useState<string[]>([]);
  const [searchInput, setSearchInput] = useState('');
  const [currentQuery, setCurrentQuery] = useState('');
  
  // Audio Broadcast State
  const [isBroadcasting, setIsBroadcasting] = useState(false);
  const [isGeneratingBroadcast, setIsGeneratingBroadcast] = useState(false);
  const audioContextRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);

  // Featured AI Image State
  const [featuredImageUrl, setFeaturedImageUrl] = useState<string | null>(null);
  const [isGeneratingFeaturedImage, setIsGeneratingFeaturedImage] = useState(false);

  const fetchNews = useCallback(async (cat: NewsCategory) => {
    setIsLoading(true);
    setCurrentQuery('');
    setFeaturedImageUrl(null); // Reset featured image
    
    if (cat === NewsCategory.SAVED) {
      const saved = JSON.parse(localStorage.getItem('saved_articles') || '[]');
      setArticles(saved);
      setTickerArticles(saved.map((a: NewsArticle) => a.title));
      setIsLoading(false);
      return;
    }

    try {
      const { articles: fetchedArticles } = await geminiService.fetchLatestNews(cat);
      setArticles(fetchedArticles);
      setTickerArticles(fetchedArticles.map(a => a.title));
    } catch (error) {
      console.error("Error fetching news:", error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchInput.trim()) return;

    setIsLoading(true);
    setActiveCategory('SEARCH');
    setCurrentQuery(searchInput);
    setFeaturedImageUrl(null);
    try {
      const { articles: fetchedArticles } = await geminiService.searchByKeyword(searchInput);
      setArticles(fetchedArticles);
      setTickerArticles(fetchedArticles.map(a => a.title));
    } catch (error) {
      console.error("Error searching news:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleGenerateFeaturedAI = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!articles[0] || isGeneratingFeaturedImage) return;

    setIsGeneratingFeaturedImage(true);
    const result = await geminiService.generateImage(articles[0].title);
    if (result) {
      setFeaturedImageUrl(result);
    }
    setIsGeneratingFeaturedImage(false);
  };

  useEffect(() => {
    if (activeCategory !== 'SEARCH') {
      fetchNews(activeCategory as NewsCategory);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCategory]);

  const handleSavedUpdate = () => {
    if (activeCategory === NewsCategory.SAVED) {
      const saved = JSON.parse(localStorage.getItem('saved_articles') || '[]');
      setArticles(saved);
    }
  };

  // Audio Logic for Global Ticker Broadcast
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

  const stopBroadcast = () => {
    if (sourceRef.current) {
      try {
        sourceRef.current.stop();
      } catch (e) {
        // Source might already be stopped
      }
      sourceRef.current = null;
    }
    setIsBroadcasting(false);
  };

  const handleToggleBroadcast = async () => {
    if (isBroadcasting) {
      stopBroadcast();
      return;
    }

    if (tickerArticles.length === 0) return;

    setIsGeneratingBroadcast(true);

    // Context-aware script generation
    let scriptIntro = "Live from AI Daily World News. Here are the latest headlines: ";
    if (activeCategory === 'SEARCH') {
      scriptIntro = `Live from AI Daily World News. Here are the latest search results for "${currentQuery}": `;
    } else if (activeCategory === NewsCategory.SAVED) {
      scriptIntro = `Live from AI Daily World News. Here is a summary of your saved stories: `;
    } else {
      scriptIntro = `Live from AI Daily World News. Here are the top stories in ${activeCategory}: `;
    }

    const script = `${scriptIntro} ${tickerArticles.join(". Next story: ")}. This concludes our flash update.`;
    
    try {
      const audioBytes = await geminiService.generateSpeech(script);
      setIsGeneratingBroadcast(false);

      if (audioBytes) {
        if (!audioContextRef.current) {
          audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
        }
        
        const ctx = audioContextRef.current;
        const buffer = await decodeAudioData(audioBytes, ctx, 24000, 1);
        
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        source.onended = () => setIsBroadcasting(false);
        
        sourceRef.current = source;
        source.start();
        setIsBroadcasting(true);
      }
    } catch (err) {
      console.error("Broadcast failed", err);
      setIsGeneratingBroadcast(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-neutral-100 flex flex-col">
      {/* Top Banner Ticker */}
      <div className="bg-red-600 h-10 flex items-center overflow-hidden whitespace-nowrap relative z-40 shadow-lg">
        <div className="absolute left-0 top-0 bottom-0 px-4 bg-red-700 flex items-center z-10 font-black text-xs uppercase italic tracking-tighter">
          LIVE FLASH
        </div>
        <div className="animate-marquee flex gap-12 items-center pl-28">
          {tickerArticles.length > 0 ? (
            [...tickerArticles, ...tickerArticles].map((title, i) => (
              <span key={i} className="text-xs font-bold uppercase">
                {title} <span className="mx-4 text-white/50">•</span>
              </span>
            ))
          ) : (
            <span className="text-xs font-medium uppercase">Initializing AI News Feeds... Scanning Global Sources... Establishing Grounded Links...</span>
          )}
        </div>
      </div>

      {/* Header */}
      <header className="sticky top-0 z-30 bg-[#0a0a0a]/80 backdrop-blur-md border-b border-neutral-800 px-6 py-4">
        <div className="max-w-7xl mx-auto flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-center justify-between lg:justify-start gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-red-600 rounded-full flex items-center justify-center shadow-lg shadow-red-600/20 shrink-0">
                <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
              </div>
              <div>
                <h1 className="text-2xl font-black italic tracking-tighter uppercase leading-none">
                  AI DAILY WORLD NEWS <span className="text-red-600">LIVE</span>
                </h1>
                <p className="text-[10px] text-neutral-500 font-bold uppercase tracking-widest mt-1">
                  Powered by Gemini & Google Search Grounding
                </p>
              </div>
            </div>

            {/* AI Voice Broadcast Button */}
            <button
              onClick={handleToggleBroadcast}
              disabled={isGeneratingBroadcast || tickerArticles.length === 0}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-[10px] font-black uppercase tracking-widest transition-all ${
                isBroadcasting 
                  ? 'bg-red-600 border-red-500 text-white animate-pulse' 
                  : 'bg-neutral-900 border-neutral-700 text-neutral-400 hover:text-white hover:border-neutral-500'
              } disabled:opacity-50`}
            >
              {isGeneratingBroadcast ? (
                <div className="w-3 h-3 border-2 border-current border-t-transparent rounded-full animate-spin"></div>
              ) : isBroadcasting ? (
                <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 24 24">
                  <rect x="6" y="6" width="4" height="12" /><rect x="14" y="6" width="4" height="12" />
                </svg>
              ) : (
                <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z" />
                </svg>
              )}
              {isGeneratingBroadcast ? 'Tuning...' : isBroadcasting ? 'LIVE AUDIO' : 'START AUDIO FLASH'}
            </button>
          </div>

          <div className="flex flex-col md:flex-row items-stretch md:items-center gap-4 flex-grow max-w-3xl">
            <form onSubmit={handleSearch} className="relative flex-grow group">
              <input
                type="text"
                placeholder="SEARCH GLOBAL NEWS..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="w-full bg-neutral-900 border border-neutral-800 rounded-full py-2.5 pl-12 pr-4 text-xs font-bold tracking-widest uppercase focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600 transition-all placeholder:text-neutral-600"
              />
              <svg className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-neutral-500 group-focus-within:text-red-600 transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <button type="submit" className="hidden">Search</button>
            </form>

            <nav className="flex gap-2 overflow-x-auto pb-2 md:pb-0 scrollbar-hide shrink-0">
              {Object.values(NewsCategory).map((cat) => (
                <button
                  key={cat}
                  onClick={() => {
                    setActiveCategory(cat);
                    setSearchInput('');
                  }}
                  className={`px-4 py-2 rounded-full text-[10px] font-black uppercase tracking-wider transition-all border whitespace-nowrap flex items-center gap-2 ${
                    activeCategory === cat 
                      ? 'bg-white text-black border-white' 
                      : 'bg-transparent text-neutral-400 border-neutral-800 hover:border-neutral-600'
                  }`}
                >
                  {cat === NewsCategory.SAVED && (
                    <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" />
                    </svg>
                  )}
                  {cat}
                </button>
              ))}
            </nav>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-grow max-w-7xl mx-auto w-full px-6 py-8">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-32 space-y-6">
            <div className="relative">
              <div className="w-16 h-16 border-4 border-red-600/20 border-t-red-600 rounded-full animate-spin"></div>
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="w-2 h-2 bg-red-600 rounded-full animate-ping"></div>
              </div>
            </div>
            <div className="text-center">
              <h3 className="text-xl font-bold italic serif mb-2">
                {activeCategory === 'SEARCH' ? `Searching: "${currentQuery}"` : `Generating Today's ${activeCategory} Report`}
              </h3>
              <p className="text-neutral-500 text-sm max-w-xs mx-auto animate-pulse">
                Synthesizing real-time global event data from verified sources...
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* Search Result Indicator */}
            {activeCategory === 'SEARCH' && (
              <div className="mb-10 flex flex-col md:flex-row md:items-center justify-between border-b border-neutral-800 pb-6 gap-6">
                <div className="flex flex-col md:flex-row md:items-center gap-6">
                  <div>
                    <div className="text-[10px] font-black tracking-[0.2em] text-neutral-500 uppercase mb-1">REAL-TIME SEARCH FEED</div>
                    <div className="text-lg font-bold tracking-tight">
                      RESULTS FOR: <span className="text-red-600">"{currentQuery}"</span>
                    </div>
                  </div>
                  
                  {/* Dedicated Search Broadcast Button */}
                  <div className="flex items-center">
                    <button
                      onClick={handleToggleBroadcast}
                      disabled={isGeneratingBroadcast || articles.length === 0}
                      className={`group relative flex items-center gap-3 px-5 py-2.5 rounded-lg border-2 text-[10px] font-black uppercase tracking-widest transition-all overflow-hidden ${
                        isBroadcasting 
                          ? 'bg-red-600/10 border-red-600 text-red-500 breaking-news-glow' 
                          : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-white hover:border-neutral-600'
                      }`}
                    >
                      {isBroadcasting && (
                        <span className="absolute left-0 top-0 bottom-0 w-1 bg-red-600 animate-pulse"></span>
                      )}
                      
                      {isGeneratingBroadcast ? (
                        <div className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin"></div>
                      ) : isBroadcasting ? (
                        <div className="flex gap-0.5 items-end h-3 mb-0.5">
                          <div className="w-0.5 bg-red-600 animate-[bounce_0.6s_infinite]"></div>
                          <div className="w-0.5 bg-red-600 animate-[bounce_0.8s_infinite] delay-75"></div>
                          <div className="w-0.5 bg-red-600 animate-[bounce_0.5s_infinite] delay-150"></div>
                        </div>
                      ) : (
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
                        </svg>
                      )}
                      
                      <div className="flex flex-col items-start leading-none">
                        <span className="mb-0.5">{isGeneratingBroadcast ? 'SYNTHESIZING SEARCH AUDIO...' : isBroadcasting ? 'LIVE BROADCAST ACTIVE' : 'GENERATE SEARCH BRIEFING'}</span>
                        {isBroadcasting && (
                          <span className="text-[8px] opacity-70 animate-pulse">CLICK TO TERMINATE AUDIO</span>
                        )}
                      </div>
                    </button>
                  </div>
                </div>

                <button 
                  onClick={() => setActiveCategory(NewsCategory.WORLD)}
                  className="text-[10px] font-black uppercase tracking-[0.1em] text-neutral-500 hover:text-red-500 transition-colors flex items-center gap-2 group"
                >
                  <span className="group-hover:-translate-x-1 transition-transform">←</span> [ EXIT SEARCH ]
                </button>
              </div>
            )}

            {/* Saved Articles Header */}
            {activeCategory === NewsCategory.SAVED && (
              <div className="mb-8 flex items-center justify-between border-b border-neutral-800 pb-4">
                <div className="text-sm font-bold tracking-widest uppercase flex items-center gap-3">
                  <span className="text-red-600">BOOKMARKED INSIGHTS</span>
                  <span className="text-neutral-600 text-[10px]">({articles.length} STORIES)</span>
                </div>
              </div>
            )}

            {/* Featured Article (Only if not in Saved mode or if Saved has items) */}
            {articles.length > 0 ? (
              <>
                <div 
                  className="mb-12 relative h-[500px] rounded-3xl overflow-hidden group cursor-pointer shadow-2xl bg-neutral-900"
                  onClick={() => setSelectedArticle(articles[0])}
                >
                  {isGeneratingFeaturedImage && (
                    <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/70 backdrop-blur-md">
                      <div className="w-12 h-12 border-4 border-red-600 border-t-transparent rounded-full animate-spin mb-4"></div>
                      <span className="text-lg font-black italic tracking-tighter uppercase text-white animate-pulse">Generating AI Editorial Visual...</span>
                    </div>
                  )}

                  <img 
                    src={featuredImageUrl || articles[0].imageUrl} 
                    className={`w-full h-full object-cover group-hover:scale-105 transition-transform duration-700 ${isGeneratingFeaturedImage ? 'opacity-0' : 'opacity-100'}`}
                    alt=""
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent"></div>
                  
                  {/* Actions Overlay for Featured */}
                  <div className="absolute top-8 right-8 flex gap-4">
                    <button 
                      onClick={handleGenerateFeaturedAI}
                      className="px-4 py-2 bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/20 text-white text-[10px] font-black uppercase tracking-widest rounded-full transition-all flex items-center gap-2"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                      </svg>
                      {featuredImageUrl ? 'REGENERATE AI VISUAL' : 'GENERATE AI EDITORIAL VISUAL'}
                    </button>
                  </div>

                  <div className="absolute bottom-0 left-0 p-8 md:p-12 w-full md:w-2/3">
                    <div className="flex items-center gap-3 mb-4">
                      <span className="bg-red-600 text-white px-3 py-1 text-xs font-black uppercase italic tracking-wider rounded">
                        {activeCategory === 'SEARCH' ? 'MATCH' : 'TOP STORY'}
                      </span>
                      {featuredImageUrl && (
                        <span className="bg-white text-black px-3 py-1 text-xs font-black uppercase tracking-wider rounded flex items-center gap-2">
                          <span className="w-2 h-2 bg-red-600 rounded-full animate-pulse"></span>
                          AI GENERATED EDITORIAL
                        </span>
                      )}
                      <span className="text-neutral-400 text-xs font-bold uppercase tracking-widest">
                        • {new Date(articles[0].timestamp).toLocaleTimeString()}
                      </span>
                    </div>
                    <h2 className="text-3xl md:text-5xl font-black text-white serif mb-6 leading-[1.1] group-hover:text-red-400 transition-colors">
                      {articles[0].title}
                    </h2>
                    <p className="text-neutral-300 text-lg md:text-xl font-medium mb-8 line-clamp-2 md:line-clamp-none">
                      {articles[0].summary}
                    </p>
                    <button className="px-8 py-3 bg-white text-black font-bold uppercase text-sm rounded-full hover:bg-red-600 hover:text-white transition-all shadow-xl">
                      Full AI Insight
                    </button>
                  </div>
                </div>

                {/* Sub Articles Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                  {articles.slice(1).map((article) => (
                    <NewsCard 
                      key={article.id} 
                      article={article} 
                      onClick={setSelectedArticle} 
                      onSavedChange={handleSavedUpdate}
                    />
                  ))}
                </div>
              </>
            ) : (
              <div className="py-20 text-center">
                <h3 className="text-2xl font-bold serif mb-4 text-neutral-500">
                  {activeCategory === NewsCategory.SAVED 
                    ? "Your reading list is empty." 
                    : "No matching headlines found."}
                </h3>
                <p className="text-neutral-600">
                  {activeCategory === NewsCategory.SAVED 
                    ? "Bookmark articles to revisit them anytime." 
                    : "Try adjusting your search terms or selecting a primary category."}
                </p>
                {activeCategory === NewsCategory.SAVED && (
                  <button 
                    onClick={() => setActiveCategory(NewsCategory.WORLD)}
                    className="mt-8 px-6 py-2 bg-red-600 text-white text-xs font-black uppercase tracking-widest rounded-full hover:bg-red-700 transition-all"
                  >
                    Browse World News
                  </button>
                )}
              </div>
            )}

            {/* Grounding Attribution */}
            <div className="mt-16 pt-8 border-t border-neutral-800 text-center">
              <p className="text-[10px] text-neutral-600 font-bold uppercase tracking-[0.2em] mb-4">
                This report was generated using Gemini 3 & verified Google Search results
              </p>
            </div>
          </>
        )}
      </main>

      {/* Footer */}
      <footer className="bg-neutral-900 border-t border-neutral-800 py-10 px-6 mt-12">
        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-12">
          <div>
             <h4 className="text-white font-black italic tracking-tighter uppercase mb-4">AI NEWS MISSION</h4>
             <p className="text-neutral-500 text-sm leading-relaxed">
               Leveraging the power of Advanced Reasoning and Google's Global Search Infrastructure to provide objective, summarized, and voice-accessible news insights for a modern world.
             </p>
          </div>
          <div>
            <h4 className="text-white font-black italic tracking-tighter uppercase mb-4">PLATFORM STATUS</h4>
            <div className="flex items-center gap-2 mb-2">
              <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
              <span className="text-xs text-neutral-400 font-bold">API STATUS: OPERATIONAL</span>
            </div>
            <div className="flex items-center gap-2 mb-2">
              <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
              <span className="text-xs text-neutral-400 font-bold">DATA FRESHNESS: REAL-TIME</span>
            </div>
          </div>
          <div>
            <h4 className="text-white font-black italic tracking-tighter uppercase mb-4">NEWSLETTER</h4>
            <div className="flex gap-2">
              <input 
                type="email" 
                placeholder="EMAIL ADDRESS" 
                className="bg-black border border-neutral-800 px-4 py-2 rounded-lg text-xs font-bold w-full focus:outline-none focus:border-red-600"
              />
              <button className="bg-red-600 text-white px-4 py-2 rounded-lg text-xs font-bold uppercase hover:bg-red-700 transition-colors">
                SUB
              </button>
            </div>
          </div>
        </div>
        <div className="max-w-7xl mx-auto mt-12 pt-8 border-t border-neutral-800 flex flex-col md:flex-row justify-between items-center gap-4 text-[10px] text-neutral-600 font-bold tracking-widest">
          <div>© 2024 AI DAILY NEWS LIVE. ALL RIGHTS RESERVED.</div>
          <div className="flex gap-6">
            <a href="#" className="hover:text-white transition-colors">TERMS OF SERVICE</a>
            <a href="#" className="hover:text-white transition-colors">PRIVACY POLICY</a>
            <a href="#" className="hover:text-white transition-colors">GCP GROUNDING INFO</a>
          </div>
        </div>
      </footer>

      {/* Article Detail Modal */}
      <ArticleModal 
        article={selectedArticle} 
        onClose={() => setSelectedArticle(null)} 
        onArticleSelect={(article) => setSelectedArticle(article)}
      />

      <style>{`
        @keyframes marquee {
          0% { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
        .animate-marquee {
          animation: marquee 60s linear infinite;
        }
        .animate-marquee:hover {
          animation-play-state: paused;
        }
        .scrollbar-hide::-webkit-scrollbar {
          display: none;
        }
        .scrollbar-hide {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
      `}</style>
    </div>
  );
};

export default App;
