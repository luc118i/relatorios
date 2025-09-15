import React from "react";
import { Container, Title } from "./styled";
import Button from "../../components/Button/Button";
import type { Page, Driver } from "../../types/index";

interface HomeProps {
  setCurrentPage: (page: Page) => void;
  drivers: Driver[];
}

const Home: React.FC<HomeProps> = ({ setCurrentPage, drivers }) => {
  return (
    <Container>
      <Title>Bem-vindo ao Sistema de Relatórios</Title>
      <Button
        label="Criar Formulário"
        onClick={() => setCurrentPage("add-form")}
      />
    </Container>
  );
};

export default Home;
