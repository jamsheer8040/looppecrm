# CRM Design System

This document serves as the primary reference for the Orbit CRM's visual language, built with Vue 3 and Vuetify 3.

## Design Tokens

### Colors
| Token | Hex/Value | Description |
| :--- | :--- | :--- |
| `--crm-accent` | `#4F46E5` | Primary action color |
| `--crm-accent-light` | `#EEF2FF` | Light background for accent elements |
| `--crm-accent-text` | `#3730A3` | Text color on light accent backgrounds |
| `--crm-success` | `#059669` | Success states |
| `--crm-warning` | `#D97706` | Warning states |
| `--crm-danger` | `#DC2626` | Error and danger states |
| `--crm-info` | `#0284C7` | Information states |

### Typography
- **Display**: 28px/500
- **H1**: 22px/500
- **H2**: 18px/500
- **H3**: 15px/500
- **Body**: 14px/400
- **Small**: 13px/400
- **Caption**: 12px/400
- **Label**: 11px/500 (Uppercase)
- **Mono**: 13px (Monospace)

## Component Library

### Buttons
- `btn-primary`: Filled accent color
- `btn-secondary`: Bordered surface color
- `btn-ghost`: Transparent background
- `btn-danger`: Red background/text
- `btn-accent-ghost`: Light indigo background

### Inputs
- Standard inputs with 36px height
- Focus state: `box-shadow: 0 0 0 3px rgba(79,70,229,0.1)`
- Support for icons and validation states

### Badges & Chips
- Use `badge-dot` for status indications (Success, Warning, Danger, Info, Neutral).
- Chips for tags with optional close buttons.

### Layout & Composition
- **Sidebar**: 200px width, minimalist navigation.
- **Metric Cards**: KPI displays with delta indicators.
- **Data Tables**: Minimalist borders, hover states.

## Implementation Guide
1. Define CSS variables in `:root`.
2. Map Vuetify theme colors to matches.
3. Use semantic HTML and provided utility classes.
