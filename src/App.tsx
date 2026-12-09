import { BrowserRouter, NavLink, Route, Routes } from 'react-router-dom'
import Animal from './paginas/Animal'
import Fazendas from './paginas/Fazendas'
import Rebanho from './paginas/Rebanho'
import { useFazendaAtual } from './paginas/fazendaAtual'

export default function App() {
  const [fazenda] = useFazendaAtual()
  return (
    <BrowserRouter>
      <header className="topo">
        <strong>Gestão Leiteira</strong>
        <span className="muted">{fazenda?.nome ?? 'Nenhuma fazenda'}</span>
        <nav>
          <NavLink to="/">Fazendas</NavLink>
          <NavLink to="/rebanho">Rebanho</NavLink>
        </nav>
      </header>
      <main>
        <Routes>
          <Route path="/" element={<Fazendas />} />
          <Route path="/rebanho" element={<Rebanho />} />
          <Route path="/animal/:id" element={<Animal />} />
        </Routes>
      </main>
    </BrowserRouter>
  )
}
