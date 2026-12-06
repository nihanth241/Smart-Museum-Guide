import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import Layout from './components/Layout';

import HomePage from './pages/HomePage';
import ExhibitsPage from './pages/ExhibitsPage';
import ExhibitDetailPage from './pages/ExhibitDetailPage';
import ScanPage from './pages/ScanPage';
import QrSheetPage from './pages/QrSheetPage';
import BookTicketsPage from './pages/BookTicketsPage';
import MyTicketsPage from './pages/MyTicketsPage';
import FavouritesPage from './pages/FavouritesPage';
import ProfilePage from './pages/ProfilePage';
import StaffScannerPage from './pages/StaffScannerPage';
import AdminDashboardPage from './pages/AdminDashboardPage';

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <Layout>
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/exhibits" element={<ExhibitsPage />} />
                <Route path="/e/:tagId" element={<ExhibitDetailPage />} />
                <Route path="/scan" element={<ScanPage />} />
                <Route path="/qr-sheet" element={<QrSheetPage />} />
                <Route path="/book" element={<BookTicketsPage />} />
                <Route path="/my-tickets" element={<MyTicketsPage />} />
                <Route path="/favourites" element={<FavouritesPage />} />
                <Route path="/profile" element={<ProfilePage />} />
                <Route path="/staff/scanner" element={<StaffScannerPage />} />
                <Route path="/admin" element={<AdminDashboardPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Layout>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
