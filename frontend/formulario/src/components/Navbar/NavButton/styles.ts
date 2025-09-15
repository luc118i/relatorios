// components/NavButton/NavButton.styles.ts
import styled from "styled-components";

interface StyledNavButtonProps {
  variant: "primary" | "secondary";
  isDropdown: boolean;
}

export const StyledNavButton = styled.button<StyledNavButtonProps>`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 0.75rem 1.25rem;
  border: none;
  border-radius: 6px;
  font-weight: 500;
  font-size: 0.9rem;
  cursor: pointer;
  transition: all 0.2s ease;
  min-width: ${(props) => (props.isDropdown ? "auto" : "100px")};

  /* Variante primária (ativo) */
  ${(props) =>
    props.variant === "primary" &&
    `
    background-color: #2563eb;
    color: white;
    box-shadow: 0 2px 4px rgba(37, 99, 235, 0.3);
    
    &:hover {
      background-color: #1d4ed8;
      transform: translateY(-1px);
    }
  `}

  /* Variante secundária (inativo) */
  ${(props) =>
    props.variant === "secondary" &&
    `
    background-color: transparent;
    color: #4b5563;
    border: 1px solid #e5e7eb;
    
    &:hover {
      background-color: #f9fafb;
      color: #2563eb;
      border-color: #2563eb;
    }
  `}
  
  .icon {
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 1.1rem;
  }

  @media (max-width: 768px) {
    padding: 0.6rem 1rem;
    font-size: 0.85rem;

    .label {
      display: ${(props) => (props.isDropdown ? "none" : "block")};
    }
  }
`;
