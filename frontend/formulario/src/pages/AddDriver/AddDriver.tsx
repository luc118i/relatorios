import React, { useState } from "react";
import { Container, Title, Form, FormGroup, Label, Input } from "./styles";
import Button from "../../components/Button/Button";
import type { Page, Driver } from "../../types/index";

interface AddDriverProps {
  setCurrentPage: (page: Page) => void;
  drivers: Driver[];
  setDrivers: (drivers: Driver[]) => void;
}

const AddDriver: React.FC<AddDriverProps> = ({
  setCurrentPage,
  drivers,
  setDrivers,
}) => {
  const [id, setId] = useState("");
  const [name, setName] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (drivers.some((driver) => driver.id === id)) {
      alert("Já existe um motorista com este ID!");
      return;
    }

    setDrivers([...drivers, { id, name }]);
    alert("Motorista adicionado com sucesso!");
    setId("");
    setName("");
  };

  return (
    <Container>
      <Title>Adicionar Novo Motorista</Title>
      <Form onSubmit={handleSubmit}>
        <FormGroup>
          <Label>ID do Motorista</Label>
          <Input
            type="text"
            value={id}
            onChange={(e) => setId(e.target.value)}
            placeholder="Digite o ID do motorista"
            required
          />
        </FormGroup>

        <FormGroup>
          <Label>Nome do Motorista</Label>
          <Input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Digite o nome do motorista"
            required
          />
        </FormGroup>

        <Button
          type="submit"
          label="Adicionar Motorista"
          onClick={() => {}} // Função vazia pois o submit é handled pelo form
        />
      </Form>
    </Container>
  );
};

export default AddDriver;
