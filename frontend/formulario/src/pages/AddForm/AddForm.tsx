import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Container,
  Title,
  Form,
  FormRow,
  FormGroup,
  Label,
  Input,
  SelectedDrivers,
  DriverTag,
  InputGroup,
  SuggestionsList,
  SuggestionItem,
  RemoveButton,
  SelectedTypes,
  TypeTag,
  AddButton,
  NotFoundMessage,
  InputWrapper,
  FormColumns,
  FormColumn,
} from "./styles";
import Button from "../../components/Button/Button";
import type { Page, Driver, FormData } from "../../types";

interface AddFormProps {
  setCurrentPage: (page: Page) => void;
  drivers: Driver[];
  forms: FormData[];
  setForms: (forms: FormData[]) => void;
  setDrivers: (drivers: Driver[]) => void;
  setFillContext: (ctx: { formId: string; drivers: Driver[] }) => void;
}

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:4000/api";

type TemplateType = "html" | "docx";

type BackendFormSummary = {
  id: number;
  nome: string;
  template_type?: TemplateType;
  html_template_id?: number | null;
};

type UiFormType = {
  id: string;
  name: string;
  backendId: number;
  templateType: TemplateType;
};

const DEBOUNCE_MS = 250;
const REFRESH_MS = 10000;

// utils
const strip = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

const toUiForm = (f: BackendFormSummary): UiFormType => ({
  id: String(f.id),
  name: f.nome,
  backendId: f.id,
  templateType: (f.template_type as TemplateType) || "html",
});

const rankForms = (needle: string) => (a: UiFormType, b: UiFormType) => {
  const q = needle.trim();
  const qn = strip(q);
  const an = strip(a.name);
  const bn = strip(b.name);
  const ax = a.id === q || an === qn ? 1 : 0;
  const bx = b.id === q || bn === qn ? 1 : 0;
  if (ax !== bx) return bx - ax;
  const as = a.id.startsWith(q) || an.startsWith(qn) ? 1 : 0;
  const bs = b.id.startsWith(q) || bn.startsWith(qn) ? 1 : 0;
  if (as !== bs) return bs - as;
  return a.name.localeCompare(b.name);
};

const AddForm: React.FC<AddFormProps> = ({
  setCurrentPage,
  drivers,
  forms,
  setForms,
  setDrivers,
  setFillContext,
}) => {
  const [driverInput, setDriverInput] = useState("");
  const [typeInput, setTypeInput] = useState("");

  const [showDriverSuggestions, setShowDriverSuggestions] = useState(false);
  const [showTypeSuggestions, setShowTypeSuggestions] = useState(false);

  const [filteredDrivers, setFilteredDrivers] = useState<Driver[]>([]);
  const [filteredTypes, setFilteredTypes] = useState<UiFormType[]>([]);

  const [selectedDrivers, setSelectedDrivers] = useState<Driver[]>([]);
  const [selectedTypes, setSelectedTypes] = useState<UiFormType[]>([]);

  const [showDriverNotFound, setShowDriverNotFound] = useState(false);
  const [showTypeNotFound, setShowTypeNotFound] = useState(false);

  const [pulseDriverButton, setPulseDriverButton] = useState(false);
  const [pulseTypeButton, setPulseTypeButton] = useState(false);

  const [formsFromApi, setFormsFromApi] = useState<UiFormType[]>([]);

  const [missingDriver, setMissingDriver] = useState(false);
  const [missingType, setMissingType] = useState(false);

  const driverInputRef = useRef<HTMLInputElement>(null);
  const typeInputRef = useRef<HTMLInputElement>(null);

  // --------- loaders (effect com abort/cleanup) ---------
  useEffect(() => {
    const ctrlDrivers = new AbortController();
    const ctrlForms = new AbortController();

    (async () => {
      try {
        const res = await fetch(`${API_URL}/motoristas`, {
          signal: ctrlDrivers.signal,
        });
        if (res.ok) {
          const data: Array<{ id: number | string; nome: string }> =
            await res.json();
          setDrivers(data.map((d) => ({ id: String(d.id), name: d.nome })));
        }
      } catch {
        /* ignore abort */
      }
    })();

    (async () => {
      try {
        const res = await fetch(`${API_URL}/formularios?template_type=html`, {
          signal: ctrlForms.signal,
        });
        if (res.ok) {
          const payload:
            | { items: BackendFormSummary[] }
            | BackendFormSummary[] = await res.json();
          const items = Array.isArray(payload) ? payload : payload.items || [];
          setFormsFromApi(
            items
              .filter((f) => (f.template_type || "html") === "html")
              .map(toUiForm)
          );
        }
      } catch {
        /* ignore abort */
      }
    })();

    const interval = window.setInterval(async () => {
      try {
        const res = await fetch(`${API_URL}/formularios?template_type=html`);
        if (!res.ok) return;
        const payload: { items: BackendFormSummary[] } | BackendFormSummary[] =
          await res.json();
        const items = Array.isArray(payload) ? payload : payload.items || [];
        setFormsFromApi(
          items
            .filter((f) => (f.template_type || "html") === "html")
            .map(toUiForm)
        );
      } catch {
        /* noop */
      }
    }, REFRESH_MS);

    return () => {
      ctrlDrivers.abort();
      ctrlForms.abort();
      window.clearInterval(interval);
    };
  }, [setDrivers]);

  // --------- lookup helpers (HTML only) ----------
  const lookupForms = async (query: string): Promise<UiFormType[]> => {
    try {
      const r = await fetch(
        `${API_URL}/formularios/lookup?q=${encodeURIComponent(query)}`
      );
      if (!r.ok) return [];
      const rows: BackendFormSummary[] = await r.json();
      return rows
        .filter((f) => (f.template_type || "html") === "html")
        .map(toUiForm);
    } catch {
      return [];
    }
  };

  const fetchFormById = async (id: string): Promise<UiFormType | null> => {
    try {
      const clean = id.trim();
      if (!/^\d+$/.test(clean)) return null;
      const res = await fetch(`${API_URL}/formularios/${clean}`);
      if (!res.ok) return null;
      const f: BackendFormSummary = await res.json();
      if ((f.template_type || "html") !== "html") return null;
      return toUiForm(f);
    } catch {
      return null;
    }
  };

  // --------- filtro motoristas ----------
  useEffect(() => {
    if (!driverInput.trim()) {
      setFilteredDrivers([]);
      setShowDriverSuggestions(false);
      setShowDriverNotFound(false);
      setPulseDriverButton(false);
      return;
    }
    const q = driverInput.toLowerCase();
    const filtered = drivers.filter(
      (d) => d.id.toLowerCase().includes(q) || d.name.toLowerCase().includes(q)
    );
    setFilteredDrivers(filtered);
    setShowDriverSuggestions(true);

    const exact = drivers.find(
      (d) => d.id === driverInput || d.name.toLowerCase() === q
    );
    const notFound = filtered.length === 0 && !exact && driverInput.length > 2;
    setShowDriverNotFound(notFound);
    setPulseDriverButton(notFound);
  }, [driverInput, drivers]);

  // --------- filtro formulários (HTML) + debounce ----------
  useEffect(() => {
    const q = typeInput.trim();
    if (!q) {
      setFilteredTypes([]);
      setShowTypeSuggestions(false);
      setShowTypeNotFound(false);
      setPulseTypeButton(false);
      return;
    }

    setShowTypeSuggestions(true);
    const t = window.setTimeout(async () => {
      const qn = strip(q);

      const local = formsFromApi.filter(
        (f) => strip(f.id).includes(qn) || strip(f.name).includes(qn)
      );

      let remote: UiFormType[] = [];
      if (local.length === 0 || /^\d+$/.test(q)) {
        remote = await lookupForms(q);
      }

      const map = new Map<string, UiFormType>();
      [...local, ...remote].forEach((f) => {
        if (f.templateType === "html") map.set(f.id, f);
      });

      const merged = Array.from(map.values()).sort(rankForms(q));
      setFilteredTypes(merged);
      setShowTypeNotFound(merged.length === 0);
      setPulseTypeButton(merged.length === 0);
    }, DEBOUNCE_MS);

    return () => window.clearTimeout(t);
  }, [typeInput, formsFromApi]);

  // --------- handlers ----------
  const handleDriverSuggestionClick = (driver: Driver) => {
    if (!selectedDrivers.some((d) => d.id === driver.id)) {
      setSelectedDrivers((prev) => [...prev, driver]);
    }
    setDriverInput("");
    setShowDriverSuggestions(false);
    setShowDriverNotFound(false);
    setPulseDriverButton(false);
    driverInputRef.current?.focus();
  };

  const handleTypeSuggestionClick = (formType: UiFormType) => {
    if (!selectedTypes.some((t) => t.id === formType.id)) {
      setSelectedTypes((prev) => [...prev, formType]);
    }
    setTypeInput("");
    setShowTypeSuggestions(false);
    setShowTypeNotFound(false);
    setPulseTypeButton(false);
    typeInputRef.current?.focus();
  };

  const handleDriverInputKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      const found = drivers.find(
        (d) => d.id === driverInput || strip(d.name) === strip(driverInput)
      );
      if (found && !selectedDrivers.some((x) => x.id === found.id)) {
        setSelectedDrivers((prev) => [...prev, found]);
        setDriverInput("");
        setShowDriverSuggestions(false);
        setShowDriverNotFound(false);
        setPulseDriverButton(false);
      }
    }
  };

  const handleTypeInputKeyDown = async (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      const q = typeInput.trim();
      if (!q) return;

      let found =
        formsFromApi.find(
          (f) =>
            f.id === q ||
            String(f.backendId) === q ||
            strip(f.name) === strip(q)
        ) || null;

      if (!found && /^\d+$/.test(q)) {
        found = await fetchFormById(q);
      }

      if (
        found &&
        found.templateType === "html" &&
        !selectedTypes.some((t) => t.id === found!.id)
      ) {
        setSelectedTypes((prev) => [...prev, found]);
        setTypeInput("");
        setShowTypeSuggestions(false);
        setShowTypeNotFound(false);
        setPulseTypeButton(false);
      }
    }
  };

  const handleInputBlur = (
    setShowSuggestions: React.Dispatch<React.SetStateAction<boolean>>
  ) => setTimeout(() => setShowSuggestions(false), 150);

  const removeDriver = (driverId: string) =>
    setSelectedDrivers((prev) => prev.filter((d) => d.id !== driverId));

  const removeType = (typeId: string) =>
    setSelectedTypes((prev) => prev.filter((t) => t.id !== typeId));

  const totalToCreate = useMemo(
    () => selectedDrivers.length * selectedTypes.length,
    [selectedDrivers.length, selectedTypes.length]
  );

  const handleAddNewDriver = () => {
    // passa o termo digitado para a próxima tela (opcional)
    sessionStorage.setItem("PREFILL_DRIVER", (driverInput || "").trim());
    setCurrentPage("add-driver"); // use o id da sua página de cadastro
  };

  // >>> NOVO: abrir o construtor dentro da SPA e pré-preencher o nome
  const handleAddNewType = () => {
    const name = (typeInput || "").trim();
    if (name) {
      sessionStorage.setItem("PREFILL_FORM_NAME", name);
    } else {
      sessionStorage.removeItem("PREFILL_FORM_NAME");
    }
    setCurrentPage("new-form");
  };

  // mantém listener para DRIVER_ADDED via postMessage (legado)
  useEffect(() => {
    const onMsg = (event: MessageEvent) => {
      if (event.data?.type === "DRIVER_ADDED") {
        fetch(`${API_URL}/motoristas`)
          .then((r) => r.json())
          .then((data: Array<{ id: number | string; nome: string }>) =>
            setDrivers(data.map((d) => ({ id: String(d.id), name: d.nome })))
          )
          .catch(() => {});
        if (event.data.driver) {
          const d: Driver = {
            id: String(event.data.driver.id),
            name: event.data.driver.nome || event.data.driver.name,
          };
          setSelectedDrivers((prev) =>
            prev.some((x) => x.id === d.id) ? prev : [...prev, d]
          );
        }
        setDriverInput("");
        setShowDriverNotFound(false);
        setPulseDriverButton(false);
      }
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, [setDrivers]);

  // >>> NOVO: quando um tipo for criado em NewForm, recarrega a lista (CustomEvent)
  useEffect(() => {
    const onTypeAdded = async () => {
      try {
        const res = await fetch(`${API_URL}/formularios?template_type=html`);
        if (!res.ok) return;
        const payload: any = await res.json();
        const items: BackendFormSummary[] = Array.isArray(payload)
          ? payload
          : payload.items || [];
        setFormsFromApi(
          items
            .filter((f) => (f.template_type || "html") === "html")
            .map(toUiForm)
        );
      } catch {
        /* noop */
      }
      setTypeInput("");
      setShowTypeNotFound(false);
      setPulseTypeButton(false);
    };

    window.addEventListener("type-added", onTypeAdded as EventListener);
    return () =>
      window.removeEventListener("type-added", onTypeAdded as EventListener);
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    let hasError = false;
    if (selectedDrivers.length === 0) {
      setMissingDriver(true);
      hasError = true;
      driverInputRef.current?.focus();
    } else setMissingDriver(false);

    if (selectedTypes.length === 0) {
      setMissingType(true);
      if (!hasError) typeInputRef.current?.focus();
      hasError = true;
    } else setMissingType(false);

    if (hasError) {
      setPulseDriverButton((p) => p || selectedDrivers.length === 0);
      setPulseTypeButton((p) => p || selectedTypes.length === 0);
      return;
    }

    const newForms: FormData[] = [];
    selectedDrivers.forEach((driver) => {
      selectedTypes.forEach((formType) => {
        newForms.push({
          id: forms.length + newForms.length + 1,
          driverId: driver.id,
          driverName: driver.name,
          formType: formType.name,
          formTypeId: String(formType.backendId),
          createdAt: new Date().toISOString(),
        });
      });
    });
    setForms([...forms, ...newForms]);

    const firstForm = selectedTypes[0];
    setFillContext({
      formId: String(firstForm.backendId),
      drivers: selectedDrivers,
    });
    setCurrentPage("fill-form");
  };

  return (
    <Container>
      <Title>Criar Novo Formulário</Title>
      <Form onSubmit={handleSubmit}>
        <FormRow>
          <FormColumns>
            {/* Motoristas */}
            <FormColumn>
              <FormGroup>
                <Label>Motorista(s)</Label>
                <InputWrapper>
                  <InputGroup>
                    <Input
                      ref={driverInputRef}
                      type="text"
                      value={driverInput}
                      onChange={(e) => {
                        setDriverInput(e.target.value);
                        if (missingDriver) setMissingDriver(false);
                      }}
                      onFocus={() =>
                        driverInput && setShowDriverSuggestions(true)
                      }
                      onBlur={() => handleInputBlur(setShowDriverSuggestions)}
                      onKeyDown={handleDriverInputKeyDown}
                      placeholder="Digite o ID ou nome do motorista"
                      style={{ flex: 1 }}
                    />
                    <AddButton
                      onClick={handleAddNewDriver}
                      className={pulseDriverButton ? "pulse" : ""}
                      title="Cadastrar novo motorista"
                      type="button"
                    >
                      +
                    </AddButton>
                  </InputGroup>

                  {showDriverNotFound && (
                    <NotFoundMessage>
                      Motorista não encontrado. Clique no botão "+" para
                      cadastrar.
                    </NotFoundMessage>
                  )}
                  {missingDriver && (
                    <NotFoundMessage>
                      Por favor, selecione pelo menos um motorista.
                    </NotFoundMessage>
                  )}
                </InputWrapper>

                {showDriverSuggestions && filteredDrivers.length > 0 && (
                  <SuggestionsList>
                    {filteredDrivers.map((driver) => (
                      <SuggestionItem
                        key={driver.id}
                        onClick={() => handleDriverSuggestionClick(driver)}
                      >
                        <span className="driver-id">{driver.id}</span>
                        <span className="driver-name">{driver.name}</span>
                      </SuggestionItem>
                    ))}
                  </SuggestionsList>
                )}

                {selectedDrivers.length > 0 && (
                  <SelectedDrivers>
                    {selectedDrivers.map((driver) => (
                      <DriverTag key={driver.id}>
                        {driver.name} ({driver.id})
                        <RemoveButton
                          onClick={() => removeDriver(driver.id)}
                          type="button"
                        >
                          ×
                        </RemoveButton>
                      </DriverTag>
                    ))}
                  </SelectedDrivers>
                )}
              </FormGroup>
            </FormColumn>

            {/* Tipos de formulário (HTML only) */}
            <FormColumn>
              <FormGroup>
                <Label>Tipo(s) de Formulário</Label>
                <InputWrapper>
                  <InputGroup>
                    <Input
                      ref={typeInputRef}
                      type="text"
                      value={typeInput}
                      onChange={(e) => {
                        setTypeInput(e.target.value);
                        if (missingType) setMissingType(false);
                      }}
                      onFocus={async () => {
                        // refresh ao focar
                        try {
                          const res = await fetch(
                            `${API_URL}/formularios?template_type=html`
                          );
                          if (res.ok) {
                            const payload: any = await res.json();
                            const items: BackendFormSummary[] = Array.isArray(
                              payload
                            )
                              ? payload
                              : payload.items || [];
                            setFormsFromApi(
                              items
                                .filter(
                                  (f) => (f.template_type || "html") === "html"
                                )
                                .map(toUiForm)
                            );
                          }
                        } catch {
                          /* noop */
                        }
                        if (typeInput) setShowTypeSuggestions(true);
                      }}
                      onBlur={() => handleInputBlur(setShowTypeSuggestions)}
                      onKeyDown={handleTypeInputKeyDown}
                      placeholder="Digite o ID numérico do formulário ou o nome"
                      style={{ flex: 1 }}
                    />
                    <AddButton
                      onClick={handleAddNewType}
                      className={pulseTypeButton ? "pulse" : ""}
                      title="Cadastrar novo tipo de formulário"
                      type="button"
                    >
                      +
                    </AddButton>
                  </InputGroup>

                  {showTypeNotFound && (
                    <NotFoundMessage>
                      Formulário não encontrado. Clique no "+" para criar no
                      construtor.
                    </NotFoundMessage>
                  )}
                  {missingType && (
                    <NotFoundMessage>
                      Por favor, selecione pelo menos um tipo de formulário.
                    </NotFoundMessage>
                  )}
                </InputWrapper>

                {showTypeSuggestions && filteredTypes.length > 0 && (
                  <SuggestionsList>
                    {filteredTypes.map((formType) => (
                      <SuggestionItem
                        key={formType.id}
                        onClick={() => handleTypeSuggestionClick(formType)}
                      >
                        <span className="type-id">{formType.id}</span>
                        <span className="type-name">{formType.name}</span>
                      </SuggestionItem>
                    ))}
                  </SuggestionsList>
                )}

                {selectedTypes.length > 0 && (
                  <SelectedTypes>
                    {selectedTypes.map((formType) => (
                      <TypeTag key={formType.id}>
                        {formType.name}
                        <RemoveButton
                          onClick={() => removeType(formType.id)}
                          type="button"
                        >
                          ×
                        </RemoveButton>
                      </TypeTag>
                    ))}
                  </SelectedTypes>
                )}
              </FormGroup>
            </FormColumn>
          </FormColumns>
        </FormRow>

        <Button
          type="submit"
          label={`Criar ${totalToCreate} Formulário(s)`}
          onClick={() => {}}
          disabled={totalToCreate === 0}
        />
      </Form>
    </Container>
  );
};

export default AddForm;
