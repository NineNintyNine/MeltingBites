import './App.css'
import Navbar from './Components/Navbar/Navbar'
import{ BrowserRouter ,Routes, Route} from 'react-router-dom'
import Home from './Pages/Home'
import Footer from './Components/Footer/Footer'
import ChatWidget from './Components/ChatWidget/ChatWidget'

function App() {
  return (
    <div className="App">
      <BrowserRouter>
      <Navbar />
      <Routes>
        <Route path='/' element={<Home />} />
      </Routes>
      <Footer />
      <ChatWidget />
      </BrowserRouter>
    </div>
  );
}

export default App;
