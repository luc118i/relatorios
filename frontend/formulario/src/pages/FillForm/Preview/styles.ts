import styled from "styled-components";

export const Container = styled.div`
  width: 100%;
  max-width: 1200px;
  margin: 0 auto;
  padding: 24px 20px;
`;

export const Title = styled.h1`
  font-size: 1.4rem;
  font-weight: 700;
  color: #1f2937;
  margin: 0 0 16px 0;
`;

export const Toolbar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
  flex-wrap: wrap;
`;

export const Tabs = styled.div`
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
`;

export const TabButton = styled.button`
  appearance: none;
  border: 1px solid #e5e7eb;
  background: #fff;
  color: #111827;
  padding: 6px 10px;
  border-radius: 999px;
  font-size: 0.9rem;
  cursor: pointer;

  &.active {
    background: #e0f2fe; /* sky-100 */
    border-color: #7dd3fc; /* sky-300 */
  }
`;

export const Actions = styled.div`
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
`;

/** ⭐ Importante: altura explícita + filhos em 100% */
export const ViewerBox = styled.div`
  height: 72vh; /* dê uma altura real */
  min-height: 520px; /* garante visual mínimo */
  border: 1px solid #e5e7eb;
  border-radius: 12px;
  overflow: hidden;
  background: #fafafa;

  embed,
  object,
  iframe {
    width: 100%;
    height: 100%;
    display: block;
    border: 0;
  }
`;
