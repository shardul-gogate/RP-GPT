import './components/ui/ui.css';
import './App.css';
import GMChat from './GameMaster.jsx'
import { ToastHost } from './components/ui/Toast'

function App() {
  return (
    <div style={{height:"100vh"}}>
      <GMChat />
      <ToastHost />
    </div>
  );
}

export default App;
