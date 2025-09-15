// components/DocxUploader/DocxUploader.tsx
import React, { useCallback, useState } from "react";
import { useDropzone } from "react-dropzone";
import {
  UploadContainer,
  UploadArea,
  UploadIcon,
  UploadText,
  FileInfo,
  ErrorMessage,
  SuccessMessage,
  FilePreview,
  FileName,
  FileSize,
  ProgressBar,
  ProgressFill,
  ActionButtons,
  EmptyState,
  EmptyIcon,
  EmptyText,
  EmptySubtext,
} from "./DocxUploader.styles";
import Button from "../Button/Button";

interface DocxUploaderProps {
  onFileUpload: (file: File, content: string) => void;
  onCancel?: () => void;
}

const DocxUploader: React.FC<DocxUploaderProps> = ({
  onFileUpload,
  onCancel,
}) => {
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string>("");
  const [success, setSuccess] = useState<string>("");
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [progress, setProgress] = useState<number>(0);

  const processFile = useCallback(
    async (fileToProcess: File) => {
      setIsProcessing(true);
      setProgress(0);

      try {
        // Simular progresso (em uma implementação real, isso seria baseado no processamento real)
        const interval = setInterval(() => {
          setProgress((prev) => {
            if (prev >= 100) {
              clearInterval(interval);
              return 100;
            }
            return prev + 10;
          });
        }, 200);

        // Verificar se é um arquivo DOCX
        if (!fileToProcess.name.endsWith(".docx")) {
          throw new Error("Por favor, selecione um arquivo .docx");
        }

        // Verificar tamanho do arquivo (máximo 5MB)
        if (fileToProcess.size > 5 * 1024 * 1024) {
          throw new Error("O arquivo deve ter no máximo 5MB");
        }

        // Simular conversão do DOCX (em uma implementação real, usaria mammoth.js)
        await new Promise((resolve) => setTimeout(resolve, 2000));

        // Simular conteúdo convertido
        const simulatedContent = `# Conteúdo do Documento\n\nEste é um exemplo de conteúdo convertido do arquivo "${fileToProcess.name}".\n\nEm uma implementação real, o conteúdo real do DOCX seria extraído aqui.`;

        clearInterval(interval);
        setProgress(100);

        onFileUpload(fileToProcess, simulatedContent);
        setSuccess("Arquivo processado com sucesso!");
        setError("");
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Erro ao processar o arquivo"
        );
        setSuccess("");
      } finally {
        setIsProcessing(false);
      }
    },
    [onFileUpload]
  );

  const onDrop = useCallback(
    async (acceptedFiles: File[]) => {
      setError("");
      setSuccess("");

      const fileToProcess = acceptedFiles[0];
      if (!fileToProcess) return;

      setFile(fileToProcess);
      await processFile(fileToProcess);
    },
    [processFile]
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
        [".docx"],
    },
    multiple: false,
    disabled: isProcessing,
  });

  const handleCancel = () => {
    setFile(null);
    setError("");
    setSuccess("");
    setProgress(0);
    onCancel?.();
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  return (
    <UploadContainer>
      {!file ? (
        <UploadArea
          {...getRootProps()}
          isDragActive={isDragActive}
          isProcessing={isProcessing}
        >
          <input {...getInputProps()} />
          <UploadIcon>📄</UploadIcon>
          <UploadText>
            {isDragActive
              ? "Solte o arquivo DOCX aqui..."
              : "Arraste um arquivo DOCX ou clique para selecionar"}
          </UploadText>
          <FileInfo>Apenas arquivos .docx são aceitos (máx. 5MB)</FileInfo>
        </UploadArea>
      ) : (
        <FilePreview>
          <FileName>📝 {file.name}</FileName>
          <FileSize>Tamanho: {formatFileSize(file.size)}</FileSize>

          {isProcessing && (
            <>
              <ProgressBar>
                <ProgressFill progress={progress} />
              </ProgressBar>
              <UploadText>Processando... {progress}%</UploadText>
            </>
          )}

          <ActionButtons>
            <Button
              label="Cancelar"
              variant="secondary"
              onClick={handleCancel}
              disabled={isProcessing}
            />
          </ActionButtons>
        </FilePreview>
      )}

      {error && <ErrorMessage>{error}</ErrorMessage>}
      {success && <SuccessMessage>{success}</SuccessMessage>}

      {!file && !isProcessing && (
        <EmptyState>
          <EmptyIcon>📋</EmptyIcon>
          <EmptyText>Nenhum arquivo selecionado</EmptyText>
          <EmptySubtext>
            Faça upload de um documento DOCX para começar a criar seu formulário
          </EmptySubtext>
        </EmptyState>
      )}
    </UploadContainer>
  );
};

export default DocxUploader;
