import React, { useState } from "react";
import {
  Nav,
  Logo,
  NavCenter,
  NavItems,
  DropdownButton,
  DropdownContent,
  PlusIcon,
} from "./Navbar.styles";
import NavButton from "./NavButton/NavButton";
import type { Page } from "../../types";

interface NavbarProps {
  currentPage: Page;
  setCurrentPage: (page: Page) => void;
}

const Navbar: React.FC<NavbarProps> = ({ currentPage, setCurrentPage }) => {
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  const toggleDropdown = () => {
    setIsDropdownOpen(!isDropdownOpen);
  };

  // Fechar o dropdown ao clicar fora dele
  React.useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (!target.closest(".dropdown-container")) {
        setIsDropdownOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  return (
    <Nav>
      <Logo>Sistema de Relatórios</Logo>

      <NavCenter>
        <NavItems>
          <NavButton
            label="Início"
            variant={currentPage === "home" ? "primary" : "secondary"}
            onClick={() => setCurrentPage("home")}
          />

          <DropdownButton className="dropdown-container">
            <NavButton
              label="Adicionar"
              variant={isDropdownOpen ? "primary" : "secondary"}
              onClick={toggleDropdown}
              icon={<PlusIcon>+</PlusIcon>}
              isDropdown={true}
            />
            {isDropdownOpen && (
              <DropdownContent>
                <NavButton
                  label="Cadastrar Motorista"
                  variant={
                    currentPage === "add-driver" ? "primary" : "secondary"
                  }
                  onClick={() => {
                    setCurrentPage("add-driver");
                    setIsDropdownOpen(false);
                  }}
                />
                <NavButton
                  label="Criar Formulário"
                  variant={currentPage === "new-form" ? "primary" : "secondary"}
                  onClick={() => {
                    setCurrentPage("new-form");
                    setIsDropdownOpen(false);
                  }}
                />
              </DropdownContent>
            )}
          </DropdownButton>

          <NavButton
            label="Histórico"
            variant={currentPage === "history" ? "primary" : "secondary"}
            onClick={() => setCurrentPage("history")}
          />
        </NavItems>
      </NavCenter>
    </Nav>
  );
};

export default Navbar;
