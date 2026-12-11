# Deploying to Azure

The stack runs on **Azure Container Apps** (web + API + ML service) with
**Azure Database for PostgreSQL – Flexible Server**. Images are built in the
cloud with **Azure Container Registry Tasks** (`az acr build`), so Docker does
not need to be installed locally.

```mermaid
flowchart LR
    U[Browser] -- HTTPS --> W[mhm-web<br/>Nginx + Angular<br/>external ingress]
    W -- http://mhm-api --> A[mhm-api<br/>Node.js / Express<br/>internal ingress]
    A -- http://mhm-ml --> M[mhm-ml<br/>ML service<br/>internal ingress]
    A -- TLS --> P[(Azure Database<br/>for PostgreSQL)]
```

Only the web app is public. API and ML service have **internal** ingress and are
reached by app name inside the Container Apps environment.

## Cost

With an **Azure for Students** account (100 USD credit, no credit card):

- PostgreSQL Burstable **B1ms**: the cheapest tier; free for 12 months on a free account (750 h/month).
- Container Apps (consumption plan): a monthly free grant covers a small demo; scale to zero when idle.
- Container Registry **Basic**: a few USD per month.

Delete everything when you are done (last step).

## 1. Prerequisites

```bash
az login
az extension add --name containerapp --upgrade
az provider register --namespace Microsoft.App
az provider register --namespace Microsoft.OperationalInsights

# Pick unique names (ACR and Postgres names must be globally unique)
RG=rg-machine-health
LOCATION=germanywestcentral          # Frankfurt
ACR=mhmregistry$RANDOM
PG=mhm-pg-$RANDOM
PG_PASSWORD='<a-strong-password>'    # do not commit this
ENV=mhm-env
```

## 2. Resource group, registry, database

```bash
az group create --name $RG --location $LOCATION

az acr create --resource-group $RG --name $ACR --sku Basic --admin-enabled true

az postgres flexible-server create \
  --resource-group $RG --name $PG --location $LOCATION \
  --tier Burstable --sku-name Standard_B1ms --storage-size 32 --version 16 \
  --admin-user mhmadmin --admin-password "$PG_PASSWORD" \
  --public-access 0.0.0.0            # allow Azure services (Container Apps)

az postgres flexible-server db create --resource-group $RG --server-name $PG --database-name mhm
```

## 3. Build the images in Azure

```bash
az acr build --registry $ACR --image mhm-api:v1 --target runtime ./api
az acr build --registry $ACR --image mhm-web:v1 ./web
az acr build --registry $ACR --image mhm-ml:v1 ./tools/ml-mock
# Real model instead of the mock (trained model must exist in models/):
# az acr build --registry $ACR --image mhm-ml:v1 ../hydraulic-condition-analysis
```

## 4. Container Apps

```bash
az containerapp env create --resource-group $RG --name $ENV --location $LOCATION

ACR_SERVER=$ACR.azurecr.io
ACR_USER=$(az acr credential show -n $ACR --query username -o tsv)
ACR_PASS=$(az acr credential show -n $ACR --query "passwords[0].value" -o tsv)
REG="--registry-server $ACR_SERVER --registry-username $ACR_USER --registry-password $ACR_PASS"

# ML service (internal)
az containerapp create --resource-group $RG --environment $ENV --name mhm-ml \
  --image $ACR_SERVER/mhm-ml:v1 $REG --min-replicas 0 --max-replicas 1
az containerapp ingress enable --resource-group $RG --name mhm-ml \
  --type internal --target-port 8000 --transport http --allow-insecure

# API (internal). The database URL is stored as a secret, not as plain text.
DB_URL="postgres://mhmadmin:$PG_PASSWORD@$PG.postgres.database.azure.com:5432/mhm?sslmode=require"
az containerapp create --resource-group $RG --environment $ENV --name mhm-api \
  --image $ACR_SERVER/mhm-api:v1 $REG --min-replicas 0 --max-replicas 2 \
  --secrets db-url="$DB_URL" \
  --env-vars DATABASE_URL=secretref:db-url ML_SERVICE_URL=http://mhm-ml LOG_LEVEL=info
az containerapp ingress enable --resource-group $RG --name mhm-api \
  --type internal --target-port 3000 --transport http --allow-insecure

# Web (public)
az containerapp create --resource-group $RG --environment $ENV --name mhm-web \
  --image $ACR_SERVER/mhm-web:v1 $REG --min-replicas 0 --max-replicas 2 \
  --env-vars API_UPSTREAM=http://mhm-api \
  --ingress external --target-port 8080

az containerapp show --resource-group $RG --name mhm-web --query properties.configuration.ingress.fqdn -o tsv
```

Open the printed address. The API container runs the database migrations on
start (`node dist/db/migrate.js`).

**Demo data:** with the stack running locally you can seed through the public
web address, because Nginx forwards `/api`:

```bash
cd api && API_URL=https://<web-fqdn>/api npm run seed
```

## 5. Updating

```bash
az acr build --registry $ACR --image mhm-web:v2 ./web
az containerapp update --resource-group $RG --name mhm-web --image $ACR_SERVER/mhm-web:v2
```

## 6. Clean up

```bash
az group delete --name $RG --yes --no-wait
```

## Notes

- **Why Container Apps:** containers without managing a Kubernetes cluster, HTTPS
  and internal service discovery built in, scale to zero for a cheap demo.
- **Production hardening (next steps):** managed identity for ACR pulls instead
  of admin credentials, private networking (VNet) for PostgreSQL, Key Vault for
  secrets, a deployment workflow with OIDC login in GitHub Actions.
