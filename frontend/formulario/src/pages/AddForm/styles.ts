// pages/AddForm/styles.ts
import styled, { keyframes } from "styled-components";

// Animação de pulsação
const pulse = keyframes`
  0% {
    transform: scale(1);
    box-shadow: 0 0 0 0 rgba(37, 99, 235, 0.7);
  }
  70% {
    transform: scale(1.05);
    box-shadow: 0 0 0 10px rgba(37, 99, 235, 0);
  }
  100% {
    transform: scale(1);
    box-shadow: 0 0 0 0 rgba(37, 99, 235, 0);
  }
`;

export const Container = styled.div`
  padding: 2rem;
  max-width: 1000px;
  margin: 0 auto;
`;

export const Title = styled.h2`
  color: #333;
  margin-bottom: 2rem;
  text-align: center;
`;

export const Form = styled.form`
  background: white;
  padding: 2rem;
  border-radius: 8px;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.1);
`;

export const FormRow = styled.div`
  margin-bottom: 2rem;
`;

export const FormColumns = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 2rem;

  @media (max-width: 768px) {
    grid-template-columns: 1fr;
    gap: 1rem;
  }
`;

export const FormColumn = styled.div`
  display: flex;
  flex-direction: column;
`;

export const FormGroup = styled.div`
  margin-bottom: 1.5rem;
  position: relative;
  flex: 1;
`;

export const Label = styled.label`
  display: block;
  margin-bottom: 0.5rem;
  font-weight: 500;
  color: #333;
`;

export const Input = styled.input`
  width: 100%;
  padding: 0.75rem;
  border: 1px solid #ddd;
  border-radius: 4px;
  font-size: 1rem;

  &:focus {
    outline: none;
    border-color: #2563eb;
    box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.2);
  }
`;

export const InputWrapper = styled.div`
  position: relative;
  width: 100%;
`;

export const InputGroup = styled.div`
  display: flex;
  gap: 0.5rem;
  align-items: center;
`;

export const SelectedDrivers = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-top: 1rem;
  padding: 0.5rem;
  border: 1px dashed #ddd;
  border-radius: 4px;
  min-height: 50px;
`;

export const SelectedTypes = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-top: 1rem;
  padding: 0.5rem;
  border: 1px dashed #ddd;
  border-radius: 4px;
  min-height: 50px;
`;

export const DriverTag = styled.div`
  display: flex;
  align-items: center;
  gap: 0.5rem;
  background-color: #e0f2fe;
  color: #0369a1;
  padding: 0.5rem 0.75rem;
  border-radius: 20px;
  font-size: 0.9rem;
  font-weight: 500;
`;

export const TypeTag = styled.div`
  display: flex;
  align-items: center;
  gap: 0.5rem;
  background-color: #d1fae5;
  color: #065f46;
  padding: 0.5rem 0.75rem;
  border-radius: 20px;
  font-size: 0.9rem;
  font-weight: 500;
`;

export const RemoveButton = styled.button`
  background: none;
  border: none;
  color: #ef4444;
  cursor: pointer;
  font-size: 1.2rem;
  line-height: 1;
  padding: 0;
  margin-left: 0.25rem;

  &:hover {
    color: #dc2626;
  }
`;

export const SuggestionsList = styled.ul`
  position: absolute;
  top: 100%;
  left: 0;
  right: 0;
  background: white;
  border: 1px solid #ddd;
  border-radius: 4px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
  max-height: 200px;
  overflow-y: auto;
  z-index: 10;
  margin-top: 0.25rem;
`;

export const SuggestionItem = styled.li`
  padding: 0.75rem;
  cursor: pointer;
  display: flex;
  justify-content: space-between;
  align-items: center;

  &:hover {
    background-color: #f1f5f9;
  }

  .driver-id,
  .type-id {
    font-weight: 600;
    color: #2563eb;
  }

  .driver-name,
  .type-name {
    color: #64748b;
  }
`;

export const AddButton = styled.button`
  background-color: #2563eb;
  color: white;
  border: none;
  border-radius: 4px;
  width: 40px;
  height: 40px;
  font-size: 1.5rem;
  font-weight: bold;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s ease;

  &:hover {
    background-color: #1d4ed8;
    transform: scale(1.1);
  }

  &.pulse {
    animation: ${pulse} 2s infinite;
    background-color: #ef4444;

    &:hover {
      background-color: #dc2626;
    }
  }
`;

export const NotFoundMessage = styled.div`
  color: #ef4444;
  font-size: 0.85rem;
  margin-top: 0.5rem;
  padding: 0.5rem;
  background-color: #fef2f2;
  border-radius: 4px;
  border-left: 3px solid #ef4444;
`;
