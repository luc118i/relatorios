import styled from "styled-components";

export const Container = styled.div`
  width: 100%;
  max-width: 960px;
  margin: 0 auto;
  padding: 24px 20px;

  @media (max-width: 768px) {
    padding: 16px 12px;
  }
`;

export const Title = styled.h1`
  font-size: 1.5rem;
  font-weight: 700;
  color: #1f2937; /* slate-800 */
  margin: 0 0 16px 0;

  @media (max-width: 768px) {
    font-size: 1.25rem;
  }
`;

export const Form = styled.form`
  background: #ffffff;
  border: 1px solid #e5e7eb; /* gray-200 */
  border-radius: 12px;
  padding: 20px;
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.04);

  display: grid;
  grid-template-columns: 1fr;
  gap: 16px;

  @media (max-width: 768px) {
    padding: 16px;
    gap: 12px;
  }
`;

export const FormGroup = styled.div`
  display: grid;
  grid-template-columns: 1fr;
  gap: 8px;
`;

export const Label = styled.label`
  font-size: 0.95rem;
  font-weight: 600;
  color: #374151; /* gray-700 */
  display: inline-flex;
  align-items: center;
  gap: 6px;

  span {
    font-weight: 700;
    color: #dc2626; /* red-600 para o * obrigatório */
  }
`;

export const Input = styled.input`
  width: 100%;
  height: 40px;
  padding: 8px 12px;

  background: #ffffff;
  border: 1px solid #d1d5db; /* gray-300 */
  border-radius: 10px;

  font-size: 0.95rem;
  color: #111827; /* gray-900 */

  outline: none;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;

  &::placeholder {
    color: #9ca3af; /* gray-400 */
  }

  &:hover {
    border-color: #9ca3af; /* gray-400 */
  }

  &:focus {
    border-color: #2563eb; /* blue-600 */
    box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.15); /* blue-600/15 */
  }

  &:disabled {
    background: #f3f4f6; /* gray-100 */
    color: #6b7280; /* gray-500 */
    cursor: not-allowed;
  }
`;

export const Select = styled.select`
  width: 100%;
  height: 40px;
  padding: 8px 12px;

  background: #ffffff;
  border: 1px solid #d1d5db;
  border-radius: 10px;

  font-size: 0.95rem;
  color: #111827;

  outline: none;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;

  &:hover {
    border-color: #9ca3af;
  }

  &:focus {
    border-color: #2563eb;
    box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.15);
  }
`;

export const ErrorText = styled.div`
  color: #dc2626;
  font-size: 0.8rem;
  margin-top: 4px;
`;
