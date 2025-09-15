import styled from "styled-components";

export const Container = styled.div`
  padding: 2rem;
  max-width: 1000px;
  margin: 0 auto;
  min-height: 100vh;
`;

export const Title = styled.h1`
  color: #333;
  text-align: center;
  margin-bottom: 2rem;
  font-size: 2rem;
`;

export const FormContainer = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2rem;
`;

export const Section = styled.section`
  background: white;
  padding: 2rem;
  border-radius: 12px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
`;

export const SectionTitle = styled.h2`
  color: #2563eb;
  margin-bottom: 0.5rem;
  font-size: 1.5rem;
`;

export const SectionDescription = styled.p`
  color: #64748b;
  margin-bottom: 1.5rem;
  line-height: 1.5;
`;

export const ContentPreview = styled.div`
  border: 2px solid #e2e8f0;
  border-radius: 8px;
  padding: 1.5rem;
  max-height: 400px;
  overflow-y: auto;
  background: #f8fafc;
  line-height: 1.6;

  h4 {
    color: #334155;
    margin-bottom: 1rem;
  }

  // Estilo para texto selecionável
  &::selection {
    background: #2563eb;
    color: white;
  }
`;

export const FieldList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 1rem;
`;

export const FormActions = styled.div`
  display: flex;
  gap: 1rem;
  justify-content: flex-end;
  padding-top: 1rem;
  border-top: 1px solid #e5e7eb;

  @media (max-width: 768px) {
    flex-direction: column;
  }
`;

export const EmptyState = styled.div`
  text-align: center;
  padding: 3rem 2rem;
  color: #64748b;
  background: #f8fafc;
  border: 2px dashed #e2e8f0;
  border-radius: 8px;
`;

export const ProcessingOverlay = styled.div`
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(255, 255, 255, 0.9);
  display: flex;
  justify-content: center;
  align-items: center;
  z-index: 1000;
  font-size: 1.5rem;
  color: #2563eb;
`;
// Adicione ao NewForm.styles.ts
export const ContentEditor = styled.div`
  border: 2px solid #e2e8f0;
  border-radius: 8px;
  padding: 1.5rem;
  max-height: 500px;
  overflow-y: auto;
  background: white;
  line-height: 1.6;
  min-height: 300px;
  cursor: text;

  &:focus {
    outline: none;
    border-color: #2563eb;
  }

  // Estilo para texto selecionado
  .selected-text {
    background-color: #ffeb3b;
    padding: 2px 0;
    border-radius: 3px;
  }
`;

export const SelectionToolbar = styled.div`
  position: absolute;
  background: white;
  border: 1px solid #ddd;
  border-radius: 6px;
  padding: 0.75rem;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
  z-index: 100;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-top: 0.5rem;

  span {
    margin-right: 1rem;
    font-weight: 500;
    color: #374151;
  }
`;

export const TextSelection = styled.div`
  margin-top: 1rem;
  padding: 1rem;
  background: #f0f9ff;
  border: 1px solid #bae6fd;
  border-radius: 6px;
`;
// NewForm.styles.ts - Adicione estes estilos:
export const SelectionModal = styled.div`
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  justify-content: center;
  align-items: center;
  z-index: 1000;
`;

export const ModalContent = styled.div`
  background: white;
  border-radius: 12px;
  padding: 2rem;
  width: 90%;
  max-width: 500px;
  max-height: 80vh;
  overflow-y: auto;
  box-shadow: 0 10px 25px rgba(0, 0, 0, 0.2);
`;

export const ModalHeader = styled.div`
  text-align: center;
  margin-bottom: 1.5rem;

  h3 {
    color: #2563eb;
    margin-bottom: 0.5rem;
  }

  p {
    color: #666;
    font-style: italic;
    background: #f5f5f5;
    padding: 1rem;
    border-radius: 6px;
    border-left: 4px solid #2563eb;
  }
`;

export const ModalBody = styled.div`
  margin-bottom: 1.5rem;
`;

export const ModalFooter = styled.div`
  border-top: 1px solid #e5e7eb;
  padding-top: 1.5rem;
`;

export const PreviousVariables = styled.div`
  margin-top: 1.5rem;
  padding: 1rem;
  background: #f8fafc;
  border-radius: 8px;
  border: 1px solid #e2e8f0;

  h4 {
    color: #374151;
    margin-bottom: 0.75rem;
    font-size: 0.9rem;
  }
`;

export const VariableItem = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.5rem;
  background: white;
  border: 1px solid #f1f5f9;
  border-radius: 4px;
  margin-bottom: 0.5rem;

  span {
    font-weight: 500;
    color: #1f2937;
  }

  small {
    color: #6b7280;
    font-size: 0.8rem;
  }
`;

/////////
// Campos organizados em linha
export const FieldItem = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1.25rem;
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
  transition: box-shadow 0.2s;

  &:hover {
    box-shadow: 0 4px 8px rgba(0, 0, 0, 0.08);
  }

  @media (max-width: 768px) {
    flex-direction: column;
    gap: 1rem;
    align-items: flex-start;
  }
`;

export const FieldName = styled.div`
  flex: 1;

  strong {
    display: block;
    font-size: 1rem;
    font-weight: 600;
    color: #1e293b;
  }

  small {
    color: #64748b;
    font-size: 0.85rem;
  }
`;

export const FieldType = styled.div`
  display: flex;
  flex-direction: column;
  margin-right: 1rem;

  label {
    font-size: 0.8rem;
    font-weight: 500;
    margin-bottom: 0.3rem;
    color: #374151;
  }
`;

export const FieldActions = styled.div`
  display: flex;
  align-items: center;
`;

export const FormGroup = styled.div`
  display: flex;
  flex-direction: column;
  margin-bottom: 1rem;

  label {
    font-weight: 500;
    font-size: 0.9rem;
    margin-bottom: 0.3rem;
    color: #374151;
  }
`;

export const InputField = styled.input`
  padding: 0.6rem 0.75rem;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  font-size: 0.9rem;
  outline: none;

  &:focus {
    border-color: #2563eb;
    box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.2);
  }
`;

export const SelectField = styled.select`
  padding: 0.6rem 0.75rem;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  font-size: 0.9rem;
  background: #fff
    url("data:image/svg+xml;utf8,<svg fill='none' stroke='%23667788' stroke-width='2' viewBox='0 0 24 24' xmlns='http://www.w3.org/2000/svg'><path stroke-linecap='round' stroke-linejoin='round' d='M19 9l-7 7-7-7'/></svg>")
    no-repeat right 0.75rem center;
  background-size: 1rem;
  appearance: none;
  cursor: pointer;

  &:focus {
    border-color: #2563eb;
    box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.2);
    outline: none;
  }
`;
export const SearchFab = styled.button`
  position: fixed;
  /* se tiver uma CSS var do header, use-a; senão, 56px como fallback */
  top: calc(var(--app-header-height, 56px) + 12px);
  left: 16px;

  width: 44px;
  height: 44px;
  border-radius: 999px;
  border: 1px solid #e5e7eb;
  background: #fff;
  display: grid;
  place-items: center;
  cursor: pointer;
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.08);
  z-index: 2000; /* acima do header */

  color: #374151;
  transition: transform 0.12s ease, box-shadow 0.12s ease;
  &:hover {
    transform: translateY(-1px);
    box-shadow: 0 10px 24px rgba(0, 0, 0, 0.1);
  }
  &:active {
    transform: translateY(0);
  }
`;
