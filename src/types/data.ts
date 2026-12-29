import {
  Video,
  Plan,
  Playlist,
  ContentCategory,
  Season,
} from './index';

export const LEGACY_VIDEO_CATALOG: Video[] = [
  {
    id: '13',
    youtubeId: 'zDLGiBsD2W4',
    title: 'Minecraft Sobrevivência: #1 Sobreviver sozinho no meio do nada',
    thumbnail: 'https://img.youtube.com/vi/zDLGiBsD2W4/sddefault.jpg',
    category: 'Games',
    subcategory: 'Minecraft',
    duration: '15:32',
    views: '449',
    uploadDate: '2026-04-29',
    isNew: true,
    isFeatured: true,
    description: 'Iniciando uma nova jornada de sobrevivência no Minecraft! Começando do zero, sozinho no meio do nada. Vamos construir uma base, conseguir recursos e aprender a sobreviver neste mundo hostil.',
    creator: 'MasterPllays',
    tags: ['Minecraft', 'Gameplay', 'Sobrevivência', 'Let\'s Play']
  },
  {
    id: '1',
    title: 'Tutorial React Avançado - Hooks e Context API',
    thumbnail: 'https://images.unsplash.com/photo-1633356122544-f134324a6cee?w=400&h=225&fit=crop',
    category: 'Programação',
    duration: '45:30',
    views: '12.5K',
    uploadDate: '2024-12-20',
    isNew: true,
    isFeatured: true,
    description: 'Aprenda os conceitos avançados do React com hooks modernos e gerenciamento de estado global.',
    creator: 'DevMaster',
    tags: ['React', 'JavaScript', 'Frontend']
  },
  {
    id: '2',
    title: 'Design de Interfaces Modernas com Figma',
    thumbnail: 'https://images.unsplash.com/photo-1561070791-2526d30994b5?w=400&h=225&fit=crop',
    category: 'Design',
    duration: '32:15',
    views: '8.2K',
    uploadDate: '2024-12-18',
    description: 'Crie interfaces incríveis e modernas usando as melhores práticas do Figma.',
    creator: 'DesignPro',
    tags: ['Figma', 'UI/UX', 'Design']
  },
  {
    id: '3',
    title: 'Machine Learning Básico - Introdução à IA',
    thumbnail: 'https://images.unsplash.com/photo-1555949963-aa79dcee981c?w=400&h=225&fit=crop',
    category: 'IA',
    duration: '28:45',
    views: '15.7K',
    uploadDate: '2024-12-15',
    isNew: true,
    description: 'Descubra os fundamentos da Inteligência Artificial e Machine Learning.',
    creator: 'AI Expert',
    tags: ['Machine Learning', 'Python', 'IA']
  },
  {
    id: '4',
    title: 'Fotografia Profissional - Técnicas Avançadas',
    thumbnail: 'https://images.unsplash.com/photo-1452587925148-ce544e77e70d?w=400&h=225&fit=crop',
    category: 'Fotografia',
    duration: '52:20',
    views: '6.9K',
    uploadDate: '2024-12-12',
    description: 'Domine técnicas profissionais de fotografia e edição de imagens.',
    creator: 'PhotoMaster',
    tags: ['Fotografia', 'Camera', 'Edição']
  },
  {
    id: '5',
    title: 'Produção de Música Eletrônica 2024',
    thumbnail: 'https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?w=400&h=225&fit=crop',
    category: 'Música',
    duration: '38:12',
    views: '9.3K',
    uploadDate: '2024-12-10',
    description: 'Aprenda a produzir tracks eletrônicos com equipamentos modernos.',
    creator: 'MusicProducer',
    tags: ['Música', 'Produção', 'Eletrônica']
  },
  {
    id: '6',
    title: 'Viagem pelo Mundo - Destinos Incríveis',
    thumbnail: 'https://images.unsplash.com/photo-1488646953014-85cb44e25828?w=400&h=225&fit=crop',
    category: 'Viagem',
    duration: '41:33',
    views: '11.1K',
    uploadDate: '2024-12-08',
    description: 'Explore os destinos mais incríveis do mundo com dicas exclusivas.',
    creator: 'TravelExplorer',
    tags: ['Viagem', 'Turismo', 'Aventura']
  },
  {
    id: '7',
    title: 'Jogos Indie - Descobertas 2024',
    thumbnail: 'https://images.unsplash.com/photo-1556438064-2d7646166914?w=400&h=225&fit=crop',
    category: 'Games',
    subcategory: 'Jogos indie',
    duration: '29:45',
    views: '18.2K',
    uploadDate: '2024-12-05',
    isNew: true,
    description: 'Conheça os melhores jogos indie lançados neste ano.',
    creator: 'GameReviewer',
    tags: ['Games', 'Indie', 'Reviews']
  },
  {
    id: '8',
    title: 'Culinária Gourmet - Receitas Premium',
    thumbnail: 'https://images.unsplash.com/photo-1556909114-f6e7ad7d3136?w=400&h=225&fit=crop',
    category: 'Culinária',
    duration: '35:20',
    views: '7.8K',
    uploadDate: '2024-12-03',
    description: 'Receitas gourmet preparadas por chefs renomados.',
    creator: 'ChefGourmet',
    tags: ['Culinária', 'Receitas', 'Gourmet']
  },
  {
    id: '9',
    title: 'Fitness e Saúde - Rotina Completa',
    thumbnail: 'https://images.unsplash.com/photo-1571019613454-1cb2f99b2d8b?w=400&h=225&fit=crop',
    category: 'Fitness',
    duration: '42:10',
    views: '14.6K',
    uploadDate: '2024-12-01',
    description: 'Rotina completa de exercícios e dicas de saúde.',
    creator: 'FitnessCoach',
    tags: ['Fitness', 'Saúde', 'Exercícios']
  },
  {
    id: '10',
    title: 'Desenvolvimento Mobile com React Native',
    thumbnail: 'https://images.unsplash.com/photo-1512941937669-90a1b58e7e9c?w=400&h=225&fit=crop',
    category: 'Programação',
    duration: '55:20',
    views: '22.1K',
    uploadDate: '2024-12-05',
    isNew: true,
    description: 'Crie aplicativos móveis incríveis com React Native.',
    creator: 'MobileDev',
    tags: ['React Native', 'Mobile', 'JavaScript']
  },
  {
    id: '11',
    title: 'Ilustração Digital - Do Básico ao Avançado',
    thumbnail: 'https://images.unsplash.com/photo-1541961017774-22349e4a1262?w=400&h=225&fit=crop',
    category: 'Design',
    duration: '48:15',
    views: '9.8K',
    uploadDate: '2024-12-04',
    description: 'Aprenda ilustração digital com técnicas profissionais.',
    creator: 'DigitalArtist',
    tags: ['Design', 'Ilustração', 'Digital']
  },
  {
    id: '12',
    title: 'Deep Learning com TensorFlow',
    thumbnail: 'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?w=400&h=225&fit=crop',
    category: 'IA',
    duration: '67:30',
    views: '16.4K',
    uploadDate: '2024-12-02',
    isNew: true,
    description: 'Implemente redes neurais profundas com TensorFlow.',
    creator: 'DataScientist',
    tags: ['TensorFlow', 'Machine Learning', 'IA']
  }
];

export const VIDEOS: Video[] = LEGACY_VIDEO_CATALOG.filter(
  (video) => Boolean(video.youtubeId),
);

export const LEGACY_PLAYLIST_CATALOG: Playlist[] = [
  // Games
  {
    id: 'pl-games-minecraft',
    name: 'Minecraft Adventures',
    category: 'Games',
    subcategory: 'Minecraft',
    description: 'Série completa de sobrevivência no Minecraft. Aprenda técnicas e construa estruturas incríveis!',
    thumbnail: 'https://img.youtube.com/vi/zDLGiBsD2W4/sddefault.jpg',
    videoCount: 1,
    videoIds: ['13'],
    creator: 'MasterPllays',
    isNew: true
  },
  {
    id: 'pl-games-indie',
    name: 'Indie Games Discovery',
    category: 'Games',
    subcategory: 'Jogos indie',
    description: 'Descubra os melhores jogos indie de 2024. Reviews e gameplay de títulos independentes inovadores.',
    thumbnail: 'https://images.unsplash.com/photo-1556438064-2d7646166914?w=400&h=225&fit=crop',
    videoCount: 1,
    videoIds: ['7'],
    creator: 'GameReviewer'
  },

  // Programação
  {
    id: 'pl-prog-frontend',
    name: 'Frontend Moderno com React',
    category: 'Programação',
    description: 'Aprenda React do básico ao avançado. Hooks, Context API e muito mais!',
    thumbnail: 'https://images.unsplash.com/photo-1633356122544-f134324a6cee?w=400&h=225&fit=crop',
    videoCount: 1,
    videoIds: ['1'],
    creator: 'DevMaster',
    isNew: true
  },
  {
    id: 'pl-prog-mobile',
    name: 'React Native - Desenvolvimento Mobile',
    category: 'Programação',
    description: 'Crie aplicativos móveis profissionais com React Native. Do iniciante ao avançado.',
    thumbnail: 'https://images.unsplash.com/photo-1512941937669-90a1b58e7e9c?w=400&h=225&fit=crop',
    videoCount: 1,
    videoIds: ['10'],
    creator: 'MobileDev',
    isNew: true
  },

  // Design
  {
    id: 'pl-design-ui-ux',
    name: 'Design de Interfaces - UI/UX',
    category: 'Design',
    description: 'Domine Figma e crie interfaces modernas. Desde conceitos básicos até projetos complexos.',
    thumbnail: 'https://images.unsplash.com/photo-1561070791-2526d30994b5?w=400&h=225&fit=crop',
    videoCount: 1,
    videoIds: ['2'],
    creator: 'DesignPro'
  },
  {
    id: 'pl-design-illustration',
    name: 'Ilustração Digital',
    category: 'Design',
    description: 'Aprenda ilustração digital com técnicas profissionais. Do básico ao avançado.',
    thumbnail: 'https://images.unsplash.com/photo-1541961017774-22349e4a1262?w=400&h=225&fit=crop',
    videoCount: 1,
    videoIds: ['11'],
    creator: 'DigitalArtist'
  },

  // IA
  {
    id: 'pl-ia-basics',
    name: 'Introdução à Inteligência Artificial',
    category: 'IA',
    description: 'Fundamentos da IA e Machine Learning. Conceitos essenciais para iniciantes.',
    thumbnail: 'https://images.unsplash.com/photo-1555949963-aa79dcee981c?w=400&h=225&fit=crop',
    videoCount: 1,
    videoIds: ['3'],
    creator: 'AI Expert',
    isNew: true
  },
  {
    id: 'pl-ia-deep-learning',
    name: 'Deep Learning Avançado',
    category: 'IA',
    description: 'Redes neurais profundas com TensorFlow. Algoritmos e implementações práticas.',
    thumbnail: 'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?w=400&h=225&fit=crop',
    videoCount: 1,
    videoIds: ['12'],
    creator: 'DataScientist',
    isNew: true
  },

  // Fotografia
  {
    id: 'pl-photo-advanced',
    name: 'Fotografia Profissional',
    category: 'Fotografia',
    description: 'Técnicas avançadas de fotografia e edição de imagens. Domine a câmera como um profissional.',
    thumbnail: 'https://images.unsplash.com/photo-1452587925148-ce544e77e70d?w=400&h=225&fit=crop',
    videoCount: 1,
    videoIds: ['4'],
    creator: 'PhotoMaster'
  },

  // Música
  {
    id: 'pl-music-electronic',
    name: 'Produção de Música Eletrônica',
    category: 'Música',
    description: 'Crie músicas eletrônicas profissionais. Ferramentas, técnicas e dicas de produção.',
    thumbnail: 'https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?w=400&h=225&fit=crop',
    videoCount: 1,
    videoIds: ['5'],
    creator: 'MusicProducer'
  },

  // Viagem
  {
    id: 'pl-travel-world',
    name: 'Viagem pelo Mundo',
    category: 'Viagem',
    description: 'Explore os destinos mais incríveis do mundo. Dicas, curiosidades e roteiros completos.',
    thumbnail: 'https://images.unsplash.com/photo-1488646953014-85cb44e25828?w=400&h=225&fit=crop',
    videoCount: 1,
    videoIds: ['6'],
    creator: 'TravelExplorer'
  },

  // Culinária
  {
    id: 'pl-culinary-gourmet',
    name: 'Culinária Gourmet',
    category: 'Culinária',
    description: 'Receitas premium preparadas por chefs renomados. Técnicas e segredos da culinária fina.',
    thumbnail: 'https://images.unsplash.com/photo-1556909114-f6e7ad7d3136?w=400&h=225&fit=crop',
    videoCount: 1,
    videoIds: ['8'],
    creator: 'ChefGourmet'
  },

  // Fitness
  {
    id: 'pl-fitness-complete',
    name: 'Fitness e Saúde',
    category: 'Fitness',
    description: 'Rotina completa de exercícios e dicas de saúde. Transforme seu corpo e mente.',
    thumbnail: 'https://images.unsplash.com/photo-1571019613454-1cb2f99b2d8b?w=400&h=225&fit=crop',
    videoCount: 1,
    videoIds: ['9'],
    creator: 'FitnessCoach'
  }
];

const publishedVideoIds = new Set(VIDEOS.map((video) => video.id));

export const PLAYLISTS: Playlist[] = LEGACY_PLAYLIST_CATALOG.filter(
  (playlist) =>
    playlist.videoIds.length > 0 &&
    playlist.videoIds.every((videoId) => publishedVideoIds.has(videoId)),
);

export const PLANS: Plan[] = [
  {
    nome: 'Grátis',
    precoBase: 'R$ 0,00/mês',
    recursos: ['Acesso limitado a vídeos gratuitos', 'Qualidade SD', '1 tela simultânea', 'Anúncios']
  },
  {
    nome: 'Básico',
    precoBase: 'R$ 19,90/mês',
    desconto: 25,
    precoComDesconto: 'R$ 14,93/mês',
    periodoDesconto: '6 meses iniciais',
    recursos: ['Acesso a vídeos básicos', 'Qualidade SD', '1 tela simultânea', 'Sem anúncios']
  },
  {
    nome: 'Padrão',
    precoBase: 'R$ 39,90/mês',
    desconto: 25,
    precoComDesconto: 'R$ 29,93/mês',
    periodoDesconto: '6 meses iniciais',
    recursos: ['Acesso a todos os vídeos', 'Qualidade Full HD', '3 telas simultâneas', 'Conteúdo exclusivo', 'Sem anúncios']
  },
  {
    nome: 'Premium',
    precoBase: 'R$ 59,90/mês',
    desconto: 25,
    precoComDesconto: 'R$ 44,93/mês',
    periodoDesconto: '6 meses iniciais',
    recursos: ['Acesso a todos os vídeos', 'Qualidade 4K', 'Telas simultâneas conforme regra comercial a confirmar', 'Conteúdo exclusivo', 'Sem anúncios']
  }
];

export const CONTENT_CATEGORIES: ContentCategory[] = [
  {
    id: 'gameplay',
    label: 'Gameplay',
    legacyCategory: 'Games',
    subcategories: ['Minecraft', 'GTA', 'Fortnite'],
  },
  {
    id: 'vlogs',
    label: 'Vlogs',
    subcategories: ['Rotina', 'Bastidores', 'Viagens'],
  },
  { id: 'programacao', label: 'Programação', legacyCategory: 'Programação', subcategories: [] },
  { id: 'design', label: 'Design', legacyCategory: 'Design', subcategories: [] },
  { id: 'ia', label: 'Inteligência Artificial', legacyCategory: 'IA', subcategories: [] },
  { id: 'fotografia', label: 'Fotografia', legacyCategory: 'Fotografia', subcategories: [] },
  { id: 'musica', label: 'Música', legacyCategory: 'Música', subcategories: [] },
  { id: 'viagem', label: 'Viagem', legacyCategory: 'Viagem', subcategories: [] },
  { id: 'culinaria', label: 'Culinária', legacyCategory: 'Culinária', subcategories: [] },
  { id: 'fitness', label: 'Fitness', legacyCategory: 'Fitness', subcategories: [] },
];

export const VIDEO_CATEGORIES = [
  'Todos',
  ...CONTENT_CATEGORIES.map((category) => category.label),
];

export const getCategoryByLabel = (label: string): ContentCategory | undefined =>
  CONTENT_CATEGORIES.find((category) => category.label === label);

export const getCategoryByLegacyValue = (
  value: string,
): ContentCategory | undefined =>
  CONTENT_CATEGORIES.find(
    (category) =>
      category.legacyCategory === value ||
      category.label === value,
  );

export const getSubcategoriesForCategory = (
  categoryLabel: string,
): string[] => {
  const category = getCategoryByLabel(categoryLabel);
  if (!category) return [];

  const publishedSubcategories = VIDEOS
    .filter((video) => {
      const videoCategory = getCategoryByLegacyValue(video.category);
      return videoCategory?.id === category.id;
    })
    .map((video) => video.subcategory)
    .filter((subcategory): subcategory is string =>
      Boolean(subcategory?.trim()),
    );

  return [
    ...new Set([
      ...category.subcategories,
      ...publishedSubcategories,
    ]),
  ];
};

export const getVideoIdQueue = (playlist: Playlist): string[] => {
  if (playlist.seasons?.length) {
    return [...playlist.seasons]
      .sort((left, right) => left.order - right.order)
      .flatMap((season) => season.episodeIds);
  }
  return playlist.videoIds;
};

export const getPlaylistVideos = (playlist: Playlist): Video[] =>
  getVideoIdQueue(playlist)
    .map((videoId) => VIDEOS.find((video) => video.id === videoId))
    .filter((video): video is Video => Boolean(video));

export const getPlaylistSeason = (
  playlist: Playlist,
  videoId: string,
): Season | undefined =>
  playlist.seasons?.find((season) => season.episodeIds.includes(videoId));

export const isValidYouTubeId = (youtubeId: string | undefined): boolean =>
  Boolean(youtubeId && /^[A-Za-z0-9_-]{11}$/.test(youtubeId));

export function isRecentlyUploaded(uploadDate?: string): boolean {
  if (!uploadDate) return false;

  const publishedAt = Date.parse(`${uploadDate}T00:00:00Z`);
  const age = Date.now() - publishedAt;
  return Number.isFinite(publishedAt) && age >= 0 && age < 30 * 24 * 60 * 60 * 1000;
}
