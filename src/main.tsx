import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {AppErrorBoundary} from './components/AppErrorBoundary.tsx';
import './index.css';
import {preloadAllKboTeamLogos} from './utils/logoPreloader';
import {installBrandingTextGuard} from './utils/brandingTextGuard';

preloadAllKboTeamLogos();
// 가상 리그 전환: 화면 표시 문구의 실제 리그·구단 표기를 가상 리그 명칭으로 (세이브·내부 ID는 그대로)
installBrandingTextGuard();

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);
