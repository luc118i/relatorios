// components/DocxUploader/DocxUploader.styles.ts
import styled, { keyframes, css } from "styled-components";

// Animação de pulsação para o área de upload
const pulse = keyframes`
  0% {
    transform: scale(1);
    box-shadow: 0 0 0 0 rgba(37, 99, 235, 0.4);
  }
  70% {
    transform: scale(1.01);
    box-shadow: 0 0 0 10px rgba(37, 99, 235, 0);
  }
  100% {
    transform: scale(1);
    box-shadow: 0 0 0 0 rgba(37, 99, 235, 0);
  }
`;

// Animação para quando estiver processando
const processing = keyframes`
  0% {
    opacity: 0.6;
  }
  50% {
    opacity: 1;
  }
  100% {
    opacity: 0.6;
  }
`;

interface UploadAreaProps {
  isDragActive: boolean;
  isProcessing?: boolean;
}

export const UploadContainer = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 100%;
  max-width: 500px;
  margin: 0 auto;
  padding: 2rem;
`;

export const UploadArea = styled.div<UploadAreaProps>`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  width: 100%;
  min-height: 200px;
  border: 2px dashed #2563eb;
  border-radius: 12px;
  background-color: #f8fafc;
  padding: 2rem;
  cursor: pointer;
  transition: all 0.3s ease;
  text-align: center;

  // Efeito quando estiver com arquivo arrastando sobre
  ${(props) =>
    props.isDragActive &&
    css`
      background-color: #e0f2fe;
      border-color: #1d4ed8;
      transform: scale(1.02);
    `}

  // Efeito de pulsação para chamar atenção
  &:hover {
    animation: ${pulse} 2s infinite;
    background-color: #f0f9ff;
  }

  // Estilo quando estiver processando
  ${(props) =>
    props.isProcessing &&
    css`
      animation: ${processing} 1.5s infinite;
      background-color: #fffbeb;
      border-color: #f59e0b;
      cursor: wait;
    `}
`;

export const UploadIcon = styled.div`
  font-size: 3rem;
  margin-bottom: 1rem;
  transition: transform 0.3s ease;

  ${UploadArea}:hover & {
    transform: scale(1.2);
  }
`;

export const UploadText = styled.p`
  font-size: 1.1rem;
  font-weight: 500;
  color: #334155;
  margin-bottom: 0.5rem;
  transition: color 0.3s ease;

  ${UploadArea}:hover & {
    color: #2563eb;
  }
`;

export const FileInfo = styled.small`
  color: #64748b;
  font-size: 0.85rem;
  margin-top: 0.5rem;
`;

export const ErrorMessage = styled.div`
  color: #dc2626;
  background-color: #fef2f2;
  border: 1px solid #fecaca;
  border-radius: 6px;
  padding: 0.75rem 1rem;
  margin-top: 1rem;
  font-size: 0.9rem;
  width: 100%;
  text-align: center;
`;

export const SuccessMessage = styled.div`
  color: #059669;
  background-color: #f0fdf4;
  border: 1px solid #bbf7d0;
  border-radius: 6px;
  padding: 0.75rem 1rem;
  margin-top: 1rem;
  font-size: 0.9rem;
  width: 100%;
  text-align: center;
`;

export const FilePreview = styled.div`
  width: 100%;
  margin-top: 1.5rem;
  padding: 1rem;
  background-color: #f8fafc;
  border-radius: 8px;
  border: 1px solid #e2e8f0;
`;

export const FileName = styled.h4`
  color: #1e293b;
  margin-bottom: 0.5rem;
  font-size: 1rem;
  display: flex;
  align-items: center;
  gap: 0.5rem;
`;

export const FileSize = styled.span`
  color: #64748b;
  font-size: 0.85rem;
  margin-bottom: 1rem;
  display: block;
`;

export const ProgressBar = styled.div`
  width: 100%;
  height: 6px;
  background-color: #e2e8f0;
  border-radius: 3px;
  overflow: hidden;
  margin: 1rem 0;
`;

export const ProgressFill = styled.div<{ progress: number }>`
  height: 100%;
  background-color: #2563eb;
  border-radius: 3px;
  width: ${(props) => props.progress}%;
  transition: width 0.3s ease;
`;

export const ActionButtons = styled.div`
  display: flex;
  gap: 1rem;
  margin-top: 1.5rem;
  width: 100%;
  justify-content: center;
`;

// Componente para exibir quando não há arquivo
export const EmptyState = styled.div`
  text-align: center;
  padding: 3rem 2rem;
  color: #64748b;
`;

export const EmptyIcon = styled.div`
  font-size: 4rem;
  margin-bottom: 1rem;
  opacity: 0.5;
`;

export const EmptyText = styled.p`
  font-size: 1.1rem;
  margin-bottom: 0.5rem;
`;

export const EmptySubtext = styled.small`
  font-size: 0.9rem;
`;
