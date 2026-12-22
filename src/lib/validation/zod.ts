import { z } from "zod";

/**
 * Zod configured with Spanish fallback messages. Schemas set their own
 * messages where it matters; this covers the generic checks (max length,
 * ranges, required values) so nothing ever shows up in English.
 */
z.config({
  customError: (issue) => {
    switch (issue.code) {
      case "invalid_type":
        return issue.input === undefined || issue.input === null || issue.input === ""
          ? "Este campo es obligatorio."
          : "Revisa este valor.";
      case "too_small":
        if (issue.origin === "string")
          return Number(issue.minimum) <= 1 ? "Este campo es obligatorio." : `Usa al menos ${issue.minimum} caracteres.`;
        if (issue.origin === "array" || issue.origin === "set") return "Selecciona al menos una opción.";
        return `El valor mínimo es ${issue.minimum}.`;
      case "too_big":
        if (issue.origin === "string") return `Usa como máximo ${issue.maximum} caracteres.`;
        if (issue.origin === "array" || issue.origin === "set") return `Selecciona como máximo ${issue.maximum}.`;
        return `El valor máximo es ${issue.maximum}.`;
      case "invalid_format":
        if (issue.format === "email") return "Introduce un correo electrónico válido.";
        if (issue.format === "url") return "Introduce una URL completa, por ejemplo https://ejemplo.com.";
        if (issue.format === "uuid") return "Elige una opción válida.";
        return "El formato no es válido.";
      case "invalid_value":
        return "Elige una opción válida.";
      case "not_multiple_of":
        return `Debe ser múltiplo de ${issue.divisor}.`;
      default:
        return "Revisa este valor.";
    }
  },
});

export { z };
