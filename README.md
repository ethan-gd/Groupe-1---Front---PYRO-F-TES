# Pyro-Fêtes — Gestion des Stocks et de la Logistique

Frontend Angular de l’API Pyro-Fêtes pour la gestion des stocks et de la logistique: catalogue réglementaire, stocks multi-dépôts et approvisionnement. L’interface est en français et reprend la palette ivoire, encre et or ainsi que le logo fourni.

## Démarrage

Prérequis: Node.js/npm et l’API .NET lancée sur `http://localhost:5294`.

```powershell
npm install
npm run start
```

Ouvrir `http://localhost:4200`. Le proxy Angular (`proxy.conf.json`) transfère `/api` vers l’API locale. Pour lancer le backend du dépôt API, utiliser son profil HTTP, par exemple `dotnet run --launch-profile http`.

Les utilisateurs se connectent avec les identifiants configurés par l’API. Le frontend conserve le jeton Bearer dans le stockage local du navigateur; aucune identité de démonstration n’est codée en dur.

## Fonctionnalités

- **Tableau de bord**: indicateurs de stock, sécurité, activité et dépôts.
- **Catalogue pyrotechnique**: recherche et filtres famille, marque, classe et fournisseur; création et édition des champs réglementaires, effets, couleurs, photos par URL et vidéo YouTube. Le dernier fournisseur et le dernier prix d’achat sont affichés d’après les commandes associées.
- **Import/export**: export du catalogue en CSV et import d’un fichier CSV conforme au contrat de l’API. Le résultat d’import indique les lignes acceptées et les erreurs.
- **Stocks & dépôts**: capacité, seuil d’alerte, création et édition d’entrepôts, entrées/sorties/transferts et recherche par dépôt.
- **Consommables & matériel**: consultation, recherche et création des deux types d’articles.
- **Inventaires**: comptage physique par dépôt et application des écarts au stock; les références pyrotechniques et les articles déjà présents dans les stocks peuvent être comptés.
- **Approvisionnement et alertes**: commandes fournisseurs avec historique des prix d’achat, alertes de seuil et capacité.

Les filtres fournisseurs du catalogue s’appuient sur les lignes de commandes dont la référence correspond à celle du produit; l’API ne fournit pas de relation fournisseur permanente sur la fiche produit. Les prix d’achat et quantités sont gérés respectivement dans les commandes et les mouvements, pas directement dans la fiche produit.

## Modèle fonctionnel simplifié

```mermaid
classDiagram
  Article <|-- Product
  Article <|-- Consumable
  Article <|-- Material
  Article "1" --> "0..*" Media : photos / vidéo
  Article "1" --> "0..*" WarehouseStock : stock par dépôt
  ProductFamily "1" --> "0..*" Product
  Brand "0..1" --> "0..*" Product
  Product "*" --> "*" Effect : effets
  Product "*" --> "*" Color : couleurs
  Warehouse "1" --> "0..*" WarehouseStock
  Article "1" --> "0..*" StockMovement
  Warehouse "1" --> "0..*" Inventory
  Inventory "1" --> "0..*" InventoryContent
  Article "1" --> "0..*" InventoryContent
  Supplier "1" --> "0..*" PurchaseOrder
  PurchaseOrder "1" --> "1..*" PurchaseOrderLine
  Article "1" --> "0..*" PurchaseOrderLine
```

`Article` est le pivot partagé par les produits pyrotechniques, consommables et matériels. Les quantités sont portées par `WarehouseStock` et les opérations par `StockMovement` / `InventoryContent`.

## Routes API utilisées

- Catalogue et référentiels: `/api/products`, `/api/product-families`, `/api/brands`, `/api/effects`, `/api/colors`.
- Médias et CSV: `/api/products/{id}/images`, `/api/products/{id}/video`, `/api/products/import.csv`, `/api/products/export.csv`.
- Logistique: `/api/stocks`, `/api/warehouses`, `/api/stock-movements`, `/api/inventories`.
- Articles: `/api/consumables/GetConsumable`, `/api/consumables/CreateConsumable`, `/api/materials`.
- Approvisionnement/sécurité: `/api/purchase-orders`, `/api/suppliers`, `/api/alerts`, `/api/dashboard`.

Le proxy de développement est le seul endroit où le port backend est défini; en production, configurer le reverse proxy du déploiement pour transférer `/api` vers l’API.

## Limites d’intégration connues

- Les photos sont associées par URL et non téléversées depuis un fichier; l’API attend actuellement une URL pour chaque image.
- Le seuil d’alerte est actuellement porté par l’entrepôt (`Warehouse.LowThreshold`), même si la route API contient aussi un identifiant d’article; il n’est donc pas possible de régler un seuil distinct par produit sans évolution du backend.
- Les réponses de création/liste consommables et matériels n’incluent pas leur `ArticleId`. Une fiche nouvellement créée ne peut donc pas encore être initialisée en stock ni comptée tant qu’une ligne de stock correspondante n’est pas renvoyée par l’API.
- Les fournisseurs et prix d’achat sont portés par les lignes de commande, et non modifiables depuis la fiche produit. L’API ne renvoie pas d’`ArticleId` dans la fiche produit pour créer une commande sur une référence encore sans stock.
- Le diagramme est une vue fonctionnelle frontend, pas le diagramme physique exhaustif de la base.

## Vérification

```powershell
npm run build
npm run test -- --watch=false
```
