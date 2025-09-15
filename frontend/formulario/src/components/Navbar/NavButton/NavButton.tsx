// components/NavButton/NavButton.tsx
import React from "react";
import { StyledNavButton } from "./styles";

interface NavButtonProps {
  label: string;
  variant: "primary" | "secondary";
  onClick: () => void;
  icon?: React.ReactNode;
  isDropdown?: boolean;
}

const NavButton: React.FC<NavButtonProps> = ({
  label,
  variant,
  onClick,
  icon,
  isDropdown = false,
}) => {
  return (
    <StyledNavButton
      variant={variant}
      onClick={onClick}
      isDropdown={isDropdown}
    >
      {icon && <span className="icon">{icon}</span>}
      <span className="label">{label}</span>
    </StyledNavButton>
  );
};

export default NavButton;
