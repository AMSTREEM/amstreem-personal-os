import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import DevGallery from './design/DevGallery';
import './design/tokens.css';
import './styles.css';
import './design/primitives.css';
const root=createRoot(document.getElementById('root')!);
root.render(<React.StrictMode>{window.location.pathname==='/dev/gallery'?<DevGallery/>:<App/>}</React.StrictMode>);
