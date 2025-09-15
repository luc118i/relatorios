import styled from "styled-components";

export const Box = styled.div`
  border: 1px solid #e5e7eb;
  border-radius: 12px;
  background: #fff;
  padding: 12px;
`;

export const TopRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
`;

export const Counter = styled.div`
  font-size: 12px;
  color: #64748b;
  background: #f1f5f9;
  border: 1px solid #e2e8f0;
  padding: 4px 8px;
  border-radius: 10px;
`;

export const Hint = styled.div`
  font-size: 12px;
  color: #94a3b8;
  margin-top: 4px;
`;

export const DropArea = styled.div`
  margin-top: 8px;
  border: 2px dashed #cbd5e1;
  border-radius: 12px;
  padding: 14px;
  background: #f8fafc;
  color: #64748b;
  cursor: pointer;
  &:hover {
    background: #f1f5f9;
  }
`;

export const ErrorBanner = styled.div`
  margin-top: 8px;
  border: 1px solid #fca5a5;
  background: #fef2f2;
  color: #7f1d1d;
  border-radius: 10px;
  padding: 10px 12px;
`;

export const ActionsRow = styled.div`
  display: flex;
  gap: 12px;
  align-items: center;
  margin-top: 10px;
  font-size: 12px;
  color: #64748b;
`;

export const UploadButton = styled.button`
  background: #0ea5e9;
  color: #fff;
  border: 0;
  border-radius: 10px;
  padding: 8px 12px;
  font-weight: 600;
  cursor: pointer;
  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
`;

export const EmptyState = styled.div`
  text-align: center;
  color: #64748b;
  padding: 20px 12px;
  border-top: 1px solid #f1f5f9;
  margin-top: 8px;
`;

export const Grid = styled.div`
  margin-top: 12px;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
  gap: 12px;
`;

export const Card = styled.div`
  border: 1px solid #e5e7eb;
  border-radius: 10px;
  background: #fff;
  padding: 8px;
`;

export const Thumb = styled.img`
  width: 100%;
  aspect-ratio: 4/3;
  object-fit: cover;
  border-radius: 8px;
  border: 1px solid #f1f5f9;
  background: #f8fafc;
  margin-bottom: 8px;
`;

export const CaptionInput = styled.input`
  width: 100%;
  font-size: 12px;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid #e5e7eb;
  margin-bottom: 8px;
`;

export const RemoveBtn = styled.button`
  width: 100%;
  padding: 6px 8px;
  font-size: 12px;
  border: 1px solid #e2e8f0;
  background: #f8fafc;
  border-radius: 8px;
  cursor: pointer;
  &:hover {
    background: #eef2f7;
  }
`;
