import { useState } from "react";
import { GlobalStyle } from "./styles/GlobalStyle";
import Navbar from "./components/Navbar/Navbar";
import Home from "./pages/Home/Home";
import AddDriver from "./pages/AddDriver/AddDriver";
import AddForm from "./pages/AddForm/AddForm";
import History from "./pages/History/History";
import NewForm from "./pages/NewForm/NewForm";
import FillForm from "./pages/FillForm/FillForm";
import Preview from "./pages/FillForm/Preview/Preview";
import type { Page, Driver, FormData, PreviewPdfItem } from "./types";

function App() {
  const [currentPage, setCurrentPage] = useState<Page>("home");

  const [drivers, setDrivers] = useState<Driver[]>([
    { id: "001", name: "João Silva" },
    { id: "002", name: "Maria Santos" },
    { id: "003", name: "Pedro Almeida" },
  ]);

  const [forms, setForms] = useState<FormData[]>([]);

  // contexto para a tela de preenchimento (AddForm -> FillForm)
  const [fillContext, setFillContext] = useState<{
    formId: string;
    drivers: Driver[];
  } | null>(null);

  // ✅ estado para a tela de prévia (FillForm -> Preview)
  const [previewItems, setPreviewItems] = useState<PreviewPdfItem[]>([]);
  const clearPreview = () => setPreviewItems([]);

  const renderPage = () => {
    switch (currentPage) {
      case "home":
        return <Home setCurrentPage={setCurrentPage} drivers={drivers} />;

      case "add-driver":
        return (
          <AddDriver
            setCurrentPage={setCurrentPage}
            drivers={drivers}
            setDrivers={setDrivers}
          />
        );

      case "add-form":
        return (
          <AddForm
            setCurrentPage={setCurrentPage}
            drivers={drivers}
            forms={forms}
            setForms={setForms}
            setDrivers={setDrivers}
            // AddForm vai chamar setFillContext({ formId, drivers:[...] }) e depois setCurrentPage("fill-form")
            setFillContext={(ctx) => setFillContext(ctx)}
          />
        );

      case "new-form":
        return <NewForm setCurrentPage={setCurrentPage} />;

      case "fill-form": {
        // guard: se alguém chegou nessa página sem contexto válido
        if (!fillContext) {
          return <Home setCurrentPage={setCurrentPage} drivers={drivers} />;
        }
        return (
          <FillForm
            setCurrentPage={setCurrentPage}
            formId={fillContext.formId}
            drivers={fillContext.drivers}
            // 🆕 passa o setter de preview para o FillForm
            setPreviewItems={setPreviewItems}
          />
        );
      }

      case "preview":
        return (
          <Preview
            setCurrentPage={setCurrentPage}
            items={previewItems}
            clearPreview={clearPreview}
          />
        );

      case "history":
        return <History setCurrentPage={setCurrentPage} forms={forms} />;

      default:
        return <Home setCurrentPage={setCurrentPage} drivers={drivers} />;
    }
  };

  return (
    <>
      <GlobalStyle />
      <Navbar currentPage={currentPage} setCurrentPage={setCurrentPage} />
      {renderPage()}
    </>
  );
}

export default App;
