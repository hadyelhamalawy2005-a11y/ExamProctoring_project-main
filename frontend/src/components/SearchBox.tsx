import { useState, type FormEvent } from 'react';
import { useI18n } from '../i18n/LanguageContext';
import { Icon } from './Icon';

// A search field with its button. The term is applied when the form is submitted, not on every key press. Re-mount it
// (key={value}) when the applied term changes from outside.
export function SearchBox({ value, placeholder, onSearch }: { value: string; placeholder: string; onSearch(term: string): void }) {
  const { t } = useI18n();
  const [term, setTerm] = useState(value);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSearch(term.trim());
  };
  return (
    <form className="search-row" role="search" onSubmit={submit}>
      <input aria-label={t('courses.searchLabel')} value={term} maxLength={200} placeholder={placeholder} onChange={(event) => setTerm(event.target.value)} />
      <button type="submit" className="button button-secondary">
        <Icon name="search" size={18} />
        {t('courses.searchButton')}
      </button>
    </form>
  );
}
