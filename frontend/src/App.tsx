import { NavLink, Route, Routes } from 'react-router-dom';
import DesignsListPage from './pages/DesignsListPage';
import ProductPickerPage from './pages/ProductPickerPage';
import NewDesignWizardPage from './pages/NewDesignWizardPage';
import GenericDesignWizardPage from './pages/GenericDesignWizardPage';
import ReviewPage from './pages/ReviewPage';

export default function App() {
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="dot" />
          AI Channel Letters
        </div>
        <NavLink to="/" end className={({ isActive }) => (isActive ? 'active' : '')}>
          My Designs
        </NavLink>
        <NavLink to="/new" className={({ isActive }) => (isActive ? 'active' : '')}>
          New Design
        </NavLink>
      </aside>
      <main className="main">
        <Routes>
          <Route path="/" element={<DesignsListPage />} />
          {/* Product picker (the "AI Concept" grid) is the entry point;
              it routes to either the Channel Letters wizard or the generic
              wizard depending on which product was picked. */}
          <Route path="/new" element={<ProductPickerPage />} />
          <Route path="/new/channel-letters" element={<NewDesignWizardPage />} />
          <Route path="/new/:slug" element={<GenericDesignWizardPage />} />
          <Route path="/designs/:id" element={<ReviewPage />} />
        </Routes>
      </main>
    </div>
  );
}
