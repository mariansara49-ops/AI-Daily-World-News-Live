
export interface NewsArticle {
  id: string;
  title: string;
  summary: string;
  category: string;
  timestamp: string;
  sourceUrl: string;
  imageUrl: string;
  content?: string;
}

export enum NewsCategory {
  WORLD = 'World',
  TECH = 'Technology',
  BUSINESS = 'Business',
  SCIENCE = 'Science',
  POLITICS = 'Politics',
  CLIMATE = 'Climate',
  SAVED = 'Saved'
}

export interface GroundingSource {
  uri: string;
  title: string;
}
