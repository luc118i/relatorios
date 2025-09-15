import React from "react";
import { StyledButton } from "./Button.styles";

type Props = {
  label: string;
  onClick: () => void;
  type?: "button" | "submit" | "reset";
  variant?: "primary" | "secondary";
};

const Button: React.FC<Props> = ({
  label,
  onClick,
  type = "button",
  variant = "primary",
}) => {
  return (
    <StyledButton type={type} onClick={onClick} variant={variant}>
      {label}
    </StyledButton>
  );
};

export default Button;
