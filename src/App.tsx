
import { Routes, Route, useLocation } from 'react-router-dom';

import Header from './components/Header';
import Footer from './components/Footer';

import Home from './pages/Home';
import Videos from './pages/Videos';
import VideoDetails from './pages/VideoDetails';
import Lives from './pages/Lives';
import Clips from './pages/Clips';
import Auth from './pages/Auth';
import Profile from './pages/Profile';
import Planos from './pages/Planos';
import Pagamento from './pages/Pagamento';
import About from './pages/About';
import Settings from './pages/Settings';
import PlaylistDetails from './pages/PlaylistDetails';
import Profiles from './pages/Profiles';
import PersonalLibrary from './pages/PersonalLibrary';
import Stories from './pages/Stories';
import NotFound from './pages/NotFound';
import Notifications from './pages/Notifications';
import Admin from './pages/Admin';
import { useCatalog } from './hooks/useCatalog';

function App() {
  const { pathname } = useLocation();
  const { error, notice, reload } = useCatalog();
  const catalogPage = pathname === '/'
    || pathname.startsWith('/video/')
    || pathname.startsWith('/playlist/')
    || ['/favoritos', '/colecoes', '/historico'].includes(pathname);
  const globalCatalogError = catalogPage ? error : null;
  const globalCatalogNotice = catalogPage ? notice : null;
  return (
    <div className="flex flex-col min-h-screen">
      <Header />

      <main className="flex-grow">
        {(globalCatalogError || globalCatalogNotice) && (
          <div
            role={globalCatalogError ? 'alert' : 'status'}
            className={`mx-auto mt-20 flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 sm:px-6 lg:px-8 ${globalCatalogError ? 'text-red-200' : 'text-amber-200'}`}
          >
            <p className="rounded-xl border border-white/10 bg-black/60 px-4 py-3 text-sm">
              {globalCatalogError || globalCatalogNotice}
            </p>
            {globalCatalogError && (
              <button
                type="button"
                onClick={() => void reload()}
                className="rounded-full border border-white/15 px-4 py-2 text-sm hover:bg-white/10"
              >
                Tentar novamente
              </button>
            )}
          </div>
        )}
        <Routes>
          {/* Página inicial */}
          <Route path="/" element={<Home />} />

          {/* Conteúdos */}
          <Route path="/videos" element={<Videos />} />
          <Route path="/video/:videoId" element={<VideoDetails />} />
          <Route path="/playlist/:playlistId" element={<PlaylistDetails />} />
          <Route path="/clipes" element={<Clips />} />
          <Route path="/stories" element={<Stories />} />
          <Route path="/lives" element={<Lives />} />
          <Route path="/notificacoes" element={<Notifications />} />
          <Route path="/admin/*" element={<Admin />} />

          {/* Institucional */}
          <Route path="/about" element={<About />} />
          <Route path="/configuracoes" element={<Settings />} />
          <Route path="/settings" element={<Settings />} />

          {/* Conta e usuário */}
          <Route path="/auth" element={<Auth />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/profiles" element={<Profiles />} />
          <Route
            path="/favoritos"
            element={<PersonalLibrary />}
          />
          <Route
            path="/colecoes"
            element={<PersonalLibrary />}
          />
          <Route
            path="/historico"
            element={<PersonalLibrary />}
          />

          {/* Planos e pagamentos */}
          <Route path="/planos" element={<Planos />} />
          <Route path="/pagamento" element={<Pagamento />} />

          {/* Página não encontrada */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>

      <Footer />
    </div>
  );
}

export default App;
