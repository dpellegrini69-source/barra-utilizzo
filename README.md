# barra-utilizzo

Banda sempre visibile sopra la barra della chat di Claude Code. Mostra lo stato della cache del prompt con i minuti rimasti, il contesto usato in token e percentuale con una barra colorata, i limiti di utilizzo a 5 ore e settimanali con il tempo al reset, e il costo API stimato della sessione. Il pulsante "handoff" (tasto H) chiede a Claude un riepilogo da portare in una nuova chat. Il pulsante "dettagli" (tasto D) apre una riga con le cifre complete.

![Anteprima tema scuro](docs/anteprima-scura.png)
![Anteprima tema chiaro](docs/anteprima-chiara.png)

## Installazione

Al prompt di una sessione Claude Code nel terminale:

```
/plugin install barra-utilizzo --marketplace dpellegrini69-source/barra-utilizzo
```

Da una shell:

```bash
claude plugin install barra-utilizzo --marketplace dpellegrini69-source/barra-utilizzo
```

Nell'app desktop, dove `/plugin` non funziona: clicca + accanto alla casella del prompt, poi Plugins, Add marketplace con `dpellegrini69-source/barra-utilizzo`, poi Add plugin.

Rispondi `y` per aggiungere il marketplace e scegli lo scope utente: la barra sarà attiva in tutte le sessioni successive.

I limiti 5h e settimanali compaiono solo con un abbonamento Claude; il costo è una stima locale, non la fattura.
