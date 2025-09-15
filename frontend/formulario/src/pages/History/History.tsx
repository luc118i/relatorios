import React from "react";
import { Container, Title, Table, Th, Td, Tr, EmptyMessage } from "./styles";
import type { Page } from "../../App";

interface HistoryProps {
  setCurrentPage: (page: Page) => void;
  forms: any[];
}

const History: React.FC<HistoryProps> = ({ forms }) => {
  return (
    <Container>
      <Title>Histórico de Formulários</Title>

      {forms.length === 0 ? (
        <EmptyMessage>Nenhum formulário criado ainda.</EmptyMessage>
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>ID</Th>
              <Th>Motorista</Th>
              <Th>Data</Th>
              <Th>Observações</Th>
              <Th>Criado em</Th>
            </tr>
          </thead>
          <tbody>
            {forms.map((form) => (
              <Tr key={form.id}>
                <Td>{form.id}</Td>
                <Td>
                  {form.driverName} (ID: {form.driverId})
                </Td>
                <Td>{form.date}</Td>
                <Td>{form.observations}</Td>
                <Td>{new Date(form.createdAt).toLocaleString()}</Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
    </Container>
  );
};

export default History;
