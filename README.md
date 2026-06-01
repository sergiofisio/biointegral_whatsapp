# Biointegral Saúde WhatsApp Backend

Backend NestJS para automatizar respostas no WhatsApp da Biointegral Saúde usando apenas a API oficial WhatsApp Cloud API da Meta.

## Stack

- NestJS + TypeScript
- TypeORM + PostgreSQL
- OpenAI API com Structured Outputs
- WhatsApp Cloud API oficial da Meta
- Zod para validações
- Jest para testes
- ESLint e Prettier
- Docker Compose opcional para PostgreSQL local

Este projeto não usa WhatsApp Web, QR Code, Puppeteer, Baileys ou bibliotecas que simulam o aplicativo do WhatsApp.

## Instalação

```bash
npm install
```

Crie o arquivo `.env` a partir do exemplo:

```bash
cp .env.example .env
```

Preencha as variáveis:

```env
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/biointegral?schema=public"
OPENAI_API_KEY=""
OPENAI_MODEL=""
META_VERIFY_TOKEN=""
META_ACCESS_TOKEN=""
META_PHONE_NUMBER_ID=""
META_API_VERSION="v24.0"
APP_PORT="3000"
NODE_ENV="development"
```

Não coloque tokens reais no repositório.

## Banco de Dados

Suba o PostgreSQL local:

```bash
docker compose up -d
```

Rode as migrations TypeORM:

```bash
npm run typeorm:migrate
```

Rode o seed dos serviços iniciais:

```bash
npm run typeorm:seed
```

Serviços criados pelo seed:

- Microfisioterapia
- Biodecodage
- PSYCH-K
- Biorressonância
- Sessão Diagnóstica
- Atendimento Integrativo Online
- Atendimento Integrativo Presencial

## Executando

Desenvolvimento:

```bash
npm run start:dev
```

Produção local:

```bash
npm run build
npm run start:prod
```

Health check:

```bash
curl http://localhost:3000/health
```

## Webhook da Meta

Endpoint de verificação:

```text
GET /webhook/whatsapp
```

A Meta enviará os parâmetros:

- `hub.mode`
- `hub.verify_token`
- `hub.challenge`

O backend compara `hub.verify_token` com `META_VERIFY_TOKEN`. Se estiver correto, retorna `hub.challenge`; caso contrário, retorna `403`.

Endpoint para eventos:

```text
POST /webhook/whatsapp
```

No painel da Meta, configure a URL pública:

```text
https://SEU_DOMINIO/webhook/whatsapp
```

Selecione o campo de webhook de mensagens do WhatsApp Business Account.

## Testando com ngrok

Com o backend rodando localmente:

```bash
ngrok http 3000
```

Use a URL HTTPS do ngrok na configuração do webhook da Meta:

```text
https://SEU_SUBDOMINIO.ngrok-free.app/webhook/whatsapp
```

O mesmo valor de `META_VERIFY_TOKEN` do `.env` deve ser usado como verify token no painel da Meta.

## Envio de Mensagem

O envio usa a Cloud API oficial:

```text
POST https://graph.facebook.com/{META_API_VERSION}/{META_PHONE_NUMBER_ID}/messages
```

Payload de texto usado pelo sistema:

```json
{
  "messaging_product": "whatsapp",
  "to": "5511999999999",
  "type": "text",
  "text": {
    "preview_url": false,
    "body": "Mensagem curta e acolhedora"
  }
}
```

O token fica em `META_ACCESS_TOKEN` e nunca é logado.

## Como o Fluxo Funciona

1. `POST /webhook/whatsapp` recebe o evento da Meta.
2. O sistema extrai telefone, nome, texto e `externalMessageId`.
3. Mensagens duplicadas são ignoradas.
4. O lead é criado ou atualizado pelo telefone via TypeORM.
5. A mensagem inbound é salva no banco.
6. Se o lead estiver em `WAITING_HUMAN`, `needsHuman=true` ou `automationEnabled=false`, a automação não responde.
7. Mensagens sem texto ou mídia são encaminhadas para atendimento humano no MVP.
8. Mensagens de texto são classificadas pela OpenAI com saída JSON estruturada.
9. A resposta é gerada com tom acolhedor, ético e curto.
10. A resposta é enviada via WhatsApp Cloud API e salva como outbound.

## Handoff Humano

O lead é marcado para atendimento humano quando:

- Pede uma pessoa explicitamente.
- Relata risco, crise intensa, autoagressão ou emergência.
- Faz reclamação.
- Pede diagnóstico.
- Pergunta algo médico grave, jurídico ou muito específico.
- A classificação da IA tem confiança menor que `0.6`.
- Envia áudio, imagem, documento ou mídia no MVP.
- Insiste em preço ou horário específico sem integração com agenda.

Quando isso acontece:

- `status` vira `WAITING_HUMAN`.
- `needsHuman` vira `true`.
- `automationEnabled` vira `false`.
- Um registro é criado em `HumanHandoff`.
- Novas mensagens não recebem resposta automática até liberação manual.

Para liberar um lead, use:

```text
PATCH /leads/:id/automation
```

Body:

```json
{
  "enabled": true
}
```

## Endpoints de Leads

Listar leads:

```text
GET /leads?page=1&limit=20
```

Buscar lead com histórico:

```text
GET /leads/:id
```

Atualizar status:

```text
PATCH /leads/:id/status
```

```json
{
  "status": "QUALIFIED"
}
```

Marcar handoff:

```text
POST /leads/:id/handoff
```

```json
{
  "reason": "Cliente pediu atendimento humano."
}
```

Ativar ou desativar automação:

```text
PATCH /leads/:id/automation
```

```json
{
  "enabled": false
}
```

## OpenAI

A classificação usa JSON estruturado:

```json
{
  "intent": "GREETING",
  "confidence": 0.9,
  "painPoint": "",
  "serviceInterest": "",
  "preferredModality": "unknown",
  "needsHuman": false,
  "riskLevel": "low",
  "summary": "Resumo curto"
}
```

A geração de resposta também usa formato estruturado quando possível:

```json
{
  "reply": "Texto da resposta",
  "nextStatus": "QUALIFYING",
  "needsHuman": false,
  "handoffReason": "",
  "suggestedService": ""
}
```

Use em `OPENAI_MODEL` um modelo compatível com Structured Outputs. Se a API falhar, o sistema usa fallback seguro e curto.

## Testes

```bash
npm test
```

Cobertura básica incluída:

- Verificação do webhook da Meta.
- Extração de mensagem do payload.
- Classificação OpenAI mockada.
- Regra de handoff humano.
- Bloqueio quando `automationEnabled=false`.
- Bloqueio quando `status=WAITING_HUMAN`.
- Processamento de mensagem de texto simulada com dependências mockadas.

## Templates e Janela de 24h

Dentro da janela de atendimento de 24 horas iniciada por uma mensagem do cliente, o sistema pode responder com mensagens livres permitidas pela WhatsApp Business Platform.

Fora dessa janela, a Meta exige templates previamente aprovados. Este MVP não dispara mensagens proativas fora da janela de 24 horas; para evoluir isso, implemente um módulo separado de templates aprovados e controle explícito de opt-in.

## Evolução para Google Agenda

Este MVP não consulta agenda real. Quando o cliente pede horário específico ou insiste em agendamento, o sistema encaminha para humano.

Evolução recomendada:

1. Criar módulo `calendar`.
2. Integrar Google Calendar API com conta de serviço ou OAuth.
3. Mapear profissionais, modalidades e duração por serviço.
4. Oferecer horários disponíveis em mensagens curtas.
5. Confirmar agendamento apenas depois de validação final.
6. Registrar o evento e atualizar o lead para `SCHEDULED`.

## Observações de Segurança

- Tokens não são logados.
- Payloads são validados de forma defensiva.
- Há tratamento global de erros.
- Há rate limit básico via `@nestjs/throttler`.
- Dados sensíveis não devem ser expostos em logs ou respostas.
- A automação nunca continua quando o lead está em `WAITING_HUMAN` ou `automationEnabled=false`.

TODO: em produção, adicionar verificação de assinatura da Meta (`X-Hub-Signature-256`) com o app secret quando esse segredo estiver disponível.
