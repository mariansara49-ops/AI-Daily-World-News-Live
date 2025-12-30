
import React, { useState, useRef, useEffect } from 'react';
import { NewsArticle } from '../types';
import { geminiService } from '../services/gemini';

interface NewsCardProps {
  article: NewsArticle;
  onClick: (article: NewsArticle) => void;
  onSavedChange?: () => void;
}

const NewsCard: React.FC<NewsCardProps> = ({ article, onClick, onSavedChange }) => {
  const [displayImageUrl, setDisplayImageUrl] = useState(article.imageUrl);
  const [isGenerating, setIsGenerating] = useState(false);
  const [hasAIImage, setHasAIImage] = useState(false);
  const [showShareMenu, setShowShareMenu] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const shareMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Check if article is saved in localStorage
    const saved = JSON.parse(localStorage.getItem('saved_articles') || '[]');
    setIsSaved(saved.some((a: NewsArticle) => a.id === article.id));

    const handleClickOutside = (event: MouseEvent) => {
      if (shareMenuRef.current && !shareMenuRef.current.contains(event.target as Node)) {
        setShowShareMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [article.id]);

  const handleToggleSave = (e: React.MouseEvent) => {
    e.stopPropagation();
    const saved = JSON.parse(localStorage.getItem('saved_articles') || '[]');
    let newSaved;
    if (isSaved) {
      newSaved = saved.filter((a: NewsArticle) => a.id !== article.id);
    } else {
      newSaved = [...saved, article];
    }
    localStorage.setItem('saved_articles', JSON.stringify(newSaved));
    setIsSaved(!isSaved);
    if (onSavedChange) onSavedChange();
  };

  const handleGenerateAIImage = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isGenerating) return;

    setIsGenerating(true);
    const result = await geminiService.generateImage(article.title);
    if (result) {
      setDisplayImageUrl(result);
      setHasAIImage(true);
    }
    setIsGenerating(false);
  };

  const handleShareClick = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const shareData = {
      title: article.title,
      text: article.summary,
      url: article.sourceUrl,
    };

    if (navigator.share) {
      try {
        await navigator.share(shareData);
      } catch (err) {
        console.log("Share cancelled or failed", err);
        setShowShareMenu(!showShareMenu);
      }
    } else {
      setShowShareMenu(!showShareMenu);
    }
  };

  const shareActions = {
    email: (e: React.MouseEvent) => {
      e.stopPropagation();
      window.location.href = `mailto:?subject=${encodeURIComponent(article.title)}&body=${encodeURIComponent(article.summary + '\n\nRead more at: ' + article.sourceUrl)}`;
      setShowShareMenu(false);
    },
    twitter: (e: React.MouseEvent) => {
      e.stopPropagation();
      window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(article.title)}&url=${encodeURIComponent(article.sourceUrl)}`, '_blank');
      setShowShareMenu(false);
    },
    copy: (e: React.MouseEvent) => {
      e.stopPropagation();
      navigator.clipboard.writeText(article.sourceUrl);
      setCopyFeedback(true);
      setTimeout(() => {
        setCopyFeedback(false);
        setShowShareMenu(false);
      }, 1500);
    }
  };

  return (
    <div 
      className="group cursor-pointer bg-neutral-900/50 rounded-xl overflow-hidden border border-neutral-800 hover:border-red-500/50 transition-all duration-300 flex flex-col h-full shadow-lg relative"
      onClick={() => onClick(article)}
    >
      <div className="relative h-48 overflow-hidden bg-neutral-800">
        {isGenerating ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 backdrop-blur-sm z-10">
            <div className="w-8 h-8 border-2 border-red-500 border-t-transparent rounded-full animate-spin mb-2"></div>
            <span className="text-[10px] font-black uppercase tracking-widest text-white">Synthesizing...</span>
          </div>
        ) : (
          <div className="absolute top-3 right-3 z-20 flex flex-col gap-2">
            <button 
              onClick={handleToggleSave}
              className={`p-2 rounded-full transition-all duration-300 transform translate-y-2 group-hover:translate-y-0 shadow-lg ${
                isSaved ? 'bg-red-600 text-white opacity-100' : 'bg-black/60 hover:bg-red-600 text-white opacity-0 group-hover:opacity-100'
              }`}
              title={isSaved ? "Remove from Saved" : "Save Article"}
            >
              <svg className="w-4 h-4" fill={isSaved ? "currentColor" : "none"} stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" />
              </svg>
            </button>
            <button 
              onClick={handleGenerateAIImage}
              className="p-2 bg-black/60 hover:bg-red-600 rounded-full text-white opacity-0 group-hover:opacity-100 transition-all duration-300 transform translate-y-2 group-hover:translate-y-0 delay-75 shadow-lg"
              title="Generate AI Image"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
            </button>
            <button 
              onClick={handleShareClick}
              className="p-2 bg-black/60 hover:bg-neutral-700 rounded-full text-white opacity-0 group-hover:opacity-100 transition-all duration-300 transform translate-y-2 group-hover:translate-y-0 delay-100 shadow-lg"
              title="Share Article"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
              </svg>
            </button>
          </div>
        )}

        {/* Share Dropdown Menu */}
        {showShareMenu && (
          <div 
            ref={shareMenuRef}
            className="absolute right-3 top-32 z-30 w-40 bg-black/90 backdrop-blur-md border border-neutral-700 rounded-lg shadow-2xl overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <button 
              onClick={shareActions.twitter}
              className="w-full px-4 py-2.5 text-left text-[10px] font-bold uppercase tracking-wider text-neutral-300 hover:bg-white hover:text-black transition-colors flex items-center gap-3 border-b border-neutral-800"
            >
              <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24">
                <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
              </svg>
              Share on X
            </button>
            <button 
              onClick={shareActions.email}
              className="w-full px-4 py-2.5 text-left text-[10px] font-bold uppercase tracking-wider text-neutral-300 hover:bg-white hover:text-black transition-colors flex items-center gap-3 border-b border-neutral-800"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
              </svg>
              Email News
            </button>
            <button 
              onClick={shareActions.copy}
              className="w-full px-4 py-2.5 text-left text-[10px] font-bold uppercase tracking-wider text-neutral-300 hover:bg-white hover:text-black transition-colors flex items-center gap-3"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3" />
              </svg>
              {copyFeedback ? 'COPIED!' : 'COPY SOURCE URL'}
            </button>
          </div>
        )}

        <img 
          src={displayImageUrl} 
          alt={article.title}
          className={`w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 ${isGenerating ? 'opacity-30' : 'opacity-100'}`}
        />

        <div className="absolute top-3 left-3 flex flex-col gap-1.5 z-10">
          <span className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider bg-red-600 text-white rounded shadow-sm">
            {article.category}
          </span>
          {hasAIImage && (
            <span className="px-2 py-1 text-[10px] font-black uppercase tracking-wider bg-white text-black rounded flex items-center gap-1 shadow-sm">
              <span className="w-1.5 h-1.5 bg-red-600 rounded-full animate-pulse"></span>
              AI VISUAL
            </span>
          )}
        </div>
      </div>
      <div className="p-5 flex flex-col flex-grow">
        <div className="text-neutral-500 text-xs mb-2 flex justify-between items-center">
          <span>
            {new Date(article.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} • {new Date(article.timestamp).toLocaleDateString()}
          </span>
        </div>
        <h3 className="text-lg font-semibold mb-3 leading-snug group-hover:text-red-400 transition-colors">
          {article.title}
        </h3>
        <p className="text-neutral-400 text-sm line-clamp-3 mb-4">
          {article.summary}
        </p>
        <div className="mt-auto flex items-center text-xs font-medium text-red-500 group-hover:underline">
          READ INSIGHTS →
        </div>
      </div>
    </div>
  );
};

export default NewsCard;
