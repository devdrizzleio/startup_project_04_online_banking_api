#!/usr/bin/env pwsh
<#
.SYNOPSIS
    Setup script for Online Banking API Project
.DESCRIPTION
    This script sets up the Online Banking API with Neo4j, configures environment,
    installs dependencies, and optionally starts Docker containers or local servers.
.PARAMETER Environment
    Target environment: dev, test, or prod (default: dev)
.PARAMETER Docker
    Use Docker Compose for setup (includes Neo4j)
.PARAMETER Kubernetes
    Deploy to local Kubernetes (kind/minikube)
.PARAMETER Lambda
    Configure for AWS Lambda deployment
.PARAMETER Seed
    Seed the database with sample data
.PARAMETER SkipChecks
    Skip prerequisite checks
.PARAMETER Help
    Show help message
.EXAMPLE
    .\scripts\setup.ps1 -Environment dev -Docker
.EXAMPLE
    .\scripts\setup.ps1 -Environment prod -Kubernetes
.EXAMPLE
    .\scripts\setup.ps1 -Environment dev -Docker -Seed
#>

param(
    [Parameter(Mandatory = $false)]
    [ValidateSet("dev", "test", "prod")]
    [string]$Environment = "dev",

    [Parameter(Mandatory = $false)]
    [switch]$Docker,

    [Parameter(Mandatory = $false)]
    [switch]$Kubernetes,

    [Parameter(Mandatory = $false)]
    [switch]$Lambda,

    [Parameter(Mandatory = $false)]
    [switch]$Seed,

    [Parameter(Mandatory = $false)]
    [switch]$SkipChecks,

    [Parameter(Mandatory = $false)]
    [switch]$Help
)

# Show help
if ($Help) {
    Get-Help $PSCommandPath -Detailed
    exit 0
}

# Color functions for better output
function Write-Success { Write-Host "✅ $args" -ForegroundColor Green }
function Write-Info { Write-Host "ℹ️ $args" -ForegroundColor Cyan }
function Write-Warning { Write-Host "⚠️ $args" -ForegroundColor Yellow }
function Write-Error { Write-Host "❌ $args" -ForegroundColor Red }
function Write-Section { Write-Host "`n📌 $args" -ForegroundColor Magenta }

# Script header
Write-Host @"
╔══════════════════════════════════════════════════════════════╗
║     Online Banking API - Neo4j + Kubernetes + Serverless     ║
║                     Setup Script v1.0                         ║
╚══════════════════════════════════════════════════════════════╝
"@ -ForegroundColor Cyan

Write-Info "Environment: $Environment"
Write-Info "Options: Docker=$Docker, Kubernetes=$Kubernetes, Lambda=$Lambda, Seed=$Seed"
Write-Host ""

# =============================================
# PREREQUISITE CHECKS
# =============================================
if (-not $SkipChecks) {
    Write-Section "Checking prerequisites..."
    
    $prereqs = @(
        @{ Name = "Node.js"; Command = "node --version"; Required = $true },
        @{ Name = "npm"; Command = "npm --version"; Required = $true },
        @{ Name = "Docker"; Command = "docker --version"; Required = $Docker -or $Kubernetes },
        @{ Name = "Docker Compose"; Command = "docker-compose --version"; Required = $Docker },
        @{ Name = "kubectl"; Command = "kubectl version --client"; Required = $Kubernetes },
        @{ Name = "kind"; Command = "kind version"; Required = $Kubernetes -and (-not (Test-Path "~/.kube/config")) },
        @{ Name = "Serverless"; Command = "serverless --version"; Required = $Lambda },
        @{ Name = "AWS CLI"; Command = "aws --version"; Required = $Lambda },
        @{ Name = "Git"; Command = "git --version"; Required = $true }
    )
    
    $missingPrereqs = @()
    foreach ($prereq in $prereqs) {
        if (-not $prereq.Required) { continue }
        
        try {
            $result = Invoke-Expression $prereq.Command 2>$null
            if ($LASTEXITCODE -eq 0 -and $result) {
                Write-Success "$($prereq.Name): $($result.Trim())"
            } else {
                throw
            }
        } catch {
            Write-Error "$($prereq.Name) not found"
            $missingPrereqs += $prereq.Name
        }
    }
    
    if ($missingPrereqs.Count -gt 0) {
        Write-Error "Missing prerequisites: $($missingPrereqs -join ', ')"
        Write-Warning "Please install missing prerequisites and try again."
        exit 1
    }
    
    Write-Success "All prerequisites satisfied"
}

# =============================================
# ENVIRONMENT SETUP
# =============================================
Write-Section "Setting up environment configuration..."

# Create .env from example if not exists
if (-not (Test-Path ".env")) {
    if (Test-Path ".env.example") {
        Copy-Item ".env.example" ".env"
        Write-Success "Created .env file from .env.example"
    } else {
        Write-Error ".env.example not found!"
        exit 1
    }
} else {
    Write-Info ".env file already exists, skipping..."
}

# Generate secure keys for production
if ($Environment -eq "prod") {
    Write-Info "Generating secure keys for production..."
    
    # Generate random JWT secret
    $jwtSecret = -join ((65..90) + (97..122) + (48..57) | Get-Random -Count 32 | ForEach-Object { [char]$_ })
    
    # Update .env file
    $envContent = Get-Content ".env"
    $envContent = $envContent -replace 'JWT_SECRET=.*', "JWT_SECRET=$jwtSecret"
    $envContent | Set-Content ".env"
    
    Write-Success "JWT secret generated and saved to .env"
}

# Load environment variables
Get-Content ".env" | ForEach-Object {
    if ($_ -match "^(.*?)=(.*)$") {
        [Environment]::SetEnvironmentVariable($matches[1], $matches[2])
    }
}

# =============================================
# DEPENDENCY INSTALLATION
# =============================================
Write-Section "Installing npm dependencies..."

npm install
if ($LASTEXITCODE -ne 0) {
    Write-Error "Failed to install dependencies"
    exit 1
}
Write-Success "Dependencies installed successfully"

# =============================================
# DOCKER SETUP
# =============================================
if ($Docker) {
    Write-Section "Setting up Docker containers..."
    
    # Check if ports are available
    $ports = @(3000, 7474, 7687)
    foreach ($port in $ports) {
        $connection = Test-NetConnection -ComputerName localhost -Port $port -WarningAction SilentlyContinue
        if ($connection.TcpTestSucceeded) {
            Write-Warning "Port $port is already in use"
            $choice = Read-Host "Continue anyway? (y/n)"
            if ($choice -ne 'y') { exit 1 }
        }
    }
    
    # Select compose file based on environment
    $composeFile = if ($Environment -eq "prod") { 
        "docker/docker-compose.prod.yml" 
    } else { 
        "docker/docker-compose.yml" 
    }
    
    if (-not (Test-Path $composeFile)) {
        Write-Error "Docker compose file not found: $composeFile"
        exit 1
    }
    
    # Stop any existing containers
    Write-Info "Stopping existing containers..."
    docker-compose -f $composeFile down -v 2>$null
    
    # Start containers
    Write-Info "Starting containers..."
    docker-compose -f $composeFile up -d
    
    if ($LASTEXITCODE -ne 0) {
        Write-Error "Failed to start Docker containers"
        exit 1
    }
    
    Write-Success "Docker containers started"
    
    # Wait for Neo4j to be ready
    Write-Info "Waiting for Neo4j to be ready..."
    $maxRetries = 30
    $retryCount = 0
    $neo4jReady = $false
    
    while ($retryCount -lt $maxRetries -and -not $neo4jReady) {
        try {
            $response = Invoke-RestMethod -Uri "http://localhost:7474" -TimeoutSec 2 -ErrorAction SilentlyContinue
            if ($response) {
                $neo4jReady = $true
                Write-Success "Neo4j is ready"
            }
        } catch {
            $retryCount++
            Write-Info "Waiting for Neo4j... ($retryCount/$maxRetries)"
            Start-Sleep -Seconds 2
        }
    }
    
    if (-not $neo4jReady) {
        Write-Warning "Neo4j may not be fully ready. Check logs with: docker-compose logs neo4j"
    }
    
    # Show container status
    Write-Info "Container status:"
    docker-compose -f $composeFile ps
}

# =============================================
# KUBERNETES SETUP
# =============================================
if ($Kubernetes) {
    Write-Section "Setting up Kubernetes deployment..."
    
    # Check if cluster exists, create if not
    $clusterName = "banking-cluster"
    $clusters = kind get clusters 2>$null
    if ($LASTEXITCODE -ne 0 -or $clusters -notcontains $clusterName) {
        Write-Info "Creating kind cluster: $clusterName"
        
        @"
kind: Cluster
apiVersion: kind.x-k8s.io/v1alpha4
nodes:
- role: control-plane
- role: worker
- role: worker
"@ | kind create cluster --name $clusterName --config -
    }
    
    # Create namespace
    Write-Info "Creating namespace: banking"
    kubectl create namespace banking --dry-run=client -o yaml | kubectl apply -f -
    
    # Apply Kubernetes manifests
    $k8sFiles = @(
        "k8s/configmap.yaml",
        "k8s/secret.yaml",
        "k8s/deployment.yaml",
        "k8s/service.yaml",
        "k8s/hpa.yaml",
        "k8s/ingress.yaml"
    )
    
    foreach ($file in $k8sFiles) {
        if (Test-Path $file) {
            Write-Info "Applying $file"
            kubectl apply -f $file
        } else {
            Write-Warning "File not found: $file"
        }
    }
    
    # Wait for deployment
    Write-Info "Waiting for deployment to be ready..."
    kubectl wait --for=condition=available --timeout=120s deployment/banking-api -n banking
    
    # Get status
    Write-Info "Deployment status:"
    kubectl get all -n banking
    
    # Setup port forwarding for local access
    if ($Environment -eq "dev") {
        Write-Info "Setting up port forwarding..."
        Start-Job -ScriptBlock {
            kubectl port-forward -n banking service/banking-api-service 3000:80
        }
        Write-Success "Port forwarding started. API available at http://localhost:3000"
    }
}

# =============================================
# LAMBDA SETUP
# =============================================
if ($Lambda) {
    Write-Section "Setting up AWS Lambda deployment..."
    
    # Check AWS credentials
    $awsIdentity = aws sts get-caller-identity 2>$null
    if (-not $awsIdentity) {
        Write-Error "AWS credentials not configured. Run 'aws configure' first."
        exit 1
    }
    
    # Install serverless plugins
    Write-Info "Installing serverless plugins..."
    npm install --save-dev serverless-offline serverless-dotenv-plugin
    
    # Create serverless.yml if not exists
    if (-not (Test-Path "serverless.yml")) {
        Write-Error "serverless.yml not found"
        exit 1
    }
    
    # Deploy or offline mode
    if ($Environment -eq "prod") {
        Write-Info "Deploying to AWS Lambda..."
        serverless deploy --stage prod
    } else {
        Write-Info "Starting serverless offline mode..."
        Start-Job -ScriptBlock {
            serverless offline start --stage dev
        }
        Write-Success "Serverless offline started at http://localhost:3000"
    }
}

# =============================================
# DATABASE SEEDING
# =============================================
if ($Seed) {
    Write-Section "Seeding database with sample data..."
    
    # Wait a bit for services to be fully ready
    Start-Sleep -Seconds 5
    
    # Create seed script
    $seedScript = @'
import { getDriver } from './src/config/neo4j.js';
import { v4 as uuidv4 } from 'uuid';
import bcrypt from 'bcryptjs';

const seed = async () => {
  const driver = getDriver();
  const session = driver.session();
  
  try {
    console.log('🌱 Seeding database...');
    
    // Clear existing data
    await session.run('MATCH (n) DETACH DELETE n');
    console.log('✅ Cleared existing data');
    
    // Create users
    const users = [
      { id: uuidv4(), name: 'John Doe', email: 'john@example.com', password: 'password123', role: 'user' },
      { id: uuidv4(), name: 'Jane Smith', email: 'jane@example.com', password: 'password123', role: 'user' },
      { id: uuidv4(), name: 'Admin User', email: 'admin@example.com', password: 'admin123', role: 'admin' }
    ];
    
    for (const user of users) {
      const hashedPassword = await bcrypt.hash(user.password, 10);
      await session.run(
        `CREATE (u:User {
          id: $id,
          name: $name,
          email: $email,
          password: $password,
          role: $role,
          isActive: true,
          createdAt: datetime()
        })`,
        {
          id: user.id,
          name: user.name,
          email: user.email,
          password: hashedPassword,
          role: user.role
        }
      );
    }
    console.log(`✅ Created ${users.length} users`);
    
    // Create accounts
    const accounts = [
      { accountNumber: 'ACC-12345678', userId: users[0].id, balance: 5000 },
      { accountNumber: 'ACC-87654321', userId: users[0].id, balance: 3000 },
      { accountNumber: 'ACC-11223344', userId: users[1].id, balance: 10000 },
      { accountNumber: 'ACC-44332211', userId: users[1].id, balance: 7500 }
    ];
    
    for (const acc of accounts) {
      await session.run(
        `CREATE (a:Account {
          accountNumber: $accountNumber,
          userId: $userId,
          balance: $balance,
          createdAt: datetime()
        })`,
        acc
      );
    }
    console.log(`✅ Created ${accounts.length} accounts`);
    
    // Create sample transactions
    const transactions = [
      {
        id: uuidv4(),
        fromAccount: 'ACC-12345678',
        toAccount: 'ACC-87654321',
        amount: 500,
        description: 'Rent payment',
        status: 'completed'
      },
      {
        id: uuidv4(),
        fromAccount: 'ACC-11223344',
        toAccount: 'ACC-44332211',
        amount: 250,
        description: 'Dinner split',
        status: 'completed'
      }
    ];
    
    for (const tx of transactions) {
      await session.run(
        `CREATE (t:Transaction {
          transactionId: $id,
          fromAccount: $fromAccount,
          toAccount: $toAccount,
          amount: $amount,
          description: $description,
          status: $status,
          createdAt: datetime()
        })`,
        tx
      );
    }
    console.log(`✅ Created ${transactions.length} transactions`);
    
    console.log('✨ Database seeding complete!');
  } catch (error) {
    console.error('❌ Seeding failed:', error);
  } finally {
    await session.close();
    await driver.close();
  }
};

seed();
'@
    
    $seedFile = "scripts/seed-data.js"
    $seedScript | Out-File -FilePath $seedFile -Encoding utf8
    
    # Run seed script
    if ($Docker) {
        Write-Info "Running seed in Docker container..."
        docker exec -it online-banking-api-dev node scripts/seed-data.js
    } else {
        Write-Info "Running seed locally..."
        node $seedFile
    }
    
    if ($LASTEXITCODE -eq 0) {
        Write-Success "Database seeded successfully"
    } else {
        Write-Error "Database seeding failed"
    }
}

# =============================================
# TEST CONNECTION
# =============================================
Write-Section "Testing API connection..."

$maxRetries = 5
$retryCount = 0
$apiReady = $false

while ($retryCount -lt $maxRetries -and -not $apiReady) {
    try {
        $response = Invoke-RestMethod -Uri "http://localhost:3000/health" -TimeoutSec 2 -ErrorAction SilentlyContinue
        if ($response.success) {
            $apiReady = $true
            Write-Success "API is healthy and responding"
        }
    } catch {
        $retryCount++
        if ($retryCount -lt $maxRetries) {
            Write-Info "Waiting for API to be ready... ($retryCount/$maxRetries)"
            Start-Sleep -Seconds 2
        }
    }
}

if (-not $apiReady) {
    Write-Warning "API health check failed. The API may still be starting."
}

# =============================================
# SUMMARY
# =============================================
Write-Section "Setup Complete! 🎉"

$summary = @"
╔══════════════════════════════════════════════════════════════╗
║                      PROJECT SUMMARY                          ║
╠══════════════════════════════════════════════════════════════╣
"@

$summary += "`n║  Environment:        $Environment"

if ($Docker) {
    $summary += "`n║  Docker:             ✅ Running"
    $summary += "`n║  API URL:            http://localhost:3000"
    $summary += "`n║  Neo4j Browser:      http://localhost:7474"
    $summary += "`n║  Neo4j Bolt:         bolt://localhost:7687"
}

if ($Kubernetes) {
    $summary += "`n║  Kubernetes:         ✅ Deployed"
    $summary += "`n║  Namespace:          banking"
    $summary += "`n║  API URL:            http://localhost:3000 (port-forward)"
}

if ($Lambda) {
    $summary += "`n║  Lambda:             ✅ Configured"
    if ($Environment -eq "prod") {
        $summary += "`n║  API URL:            (check serverless output)"
    } else {
        $summary += "`n║  API URL:            http://localhost:3000 (offline)"
    }
}

$summary += @"

╠══════════════════════════════════════════════════════════════╣
║                      NEXT STEPS                               ║
╠══════════════════════════════════════════════════════════════╣
║  1. Import Thunder Client collection:                         ║
║     File → tests/thunder-collection.json                      ║
║                                                               ║
║  2. Test the API endpoints:                                   ║
║     • POST   /api/auth/register  - Create account            ║
║     • POST   /api/auth/login     - Get JWT token             ║
║     • POST   /api/accounts       - Open bank account         ║
║     • POST   /api/accounts/transfer - Send money            ║
║                                                               ║
║  3. View logs:                                                ║
"@

if ($Docker) {
    $summary += "`n║     docker-compose -f docker/docker-compose.yml logs -f api"
}

if ($Kubernetes) {
    $summary += "`n║     kubectl logs -f deployment/banking-api -n banking"
}

$summary += @"

║                                                               ║
║  4. Run tests:                                                ║
║     npm test                                                  ║
║                                                               ║
║  5. Build Docker image:                                       ║
║     npm run docker:build                                      ║
║                                                               ║
╚══════════════════════════════════════════════════════════════╝
"@

Write-Host $summary -ForegroundColor Cyan

# =============================================
# ENVIRONMENT-SPECIFIC NOTES
# =============================================
Write-Section "Environment Notes"

switch ($Environment) {
    "dev" {
        Write-Info "Development Mode:"
        Write-Info "  • Hot reload enabled"
        Write-Info "  • Debug logging active"
        Write-Info "  • CORS: all origins allowed"
    }
    "test" {
        Write-Info "Test Mode:"
        Write-Info "  • Running in test container"
        Write-Info "  • Coverage reports enabled"
    }
    "prod" {
        Write-Info "Production Mode:"
        Write-Info "  • Multi-stage Docker build"
        Write-Info "  • Secure headers enabled"
        Write-Info "  • Rate limiting active"
        Write-Info "  • PM2 process manager recommended"
        Write-Warning "Remember to:"
        Write-Warning "  • Update all secrets in production"
        Write-Warning "  • Enable SSL/TLS"
        Write-Warning "  • Set up monitoring"
    }
}

# Create useful aliases/commands file
$commandsFile = "scripts/commands.txt"
@"
# Useful Commands for Online Banking API

## Docker
docker-compose -f docker/docker-compose.yml up -d        # Start services
docker-compose -f docker/docker-compose.yml down -v     # Stop and remove volumes
docker-compose -f docker/docker-compose.yml logs -f api # View API logs
docker exec -it online-banking-api-dev sh               # Shell into API container

## Kubernetes
kubectl get pods -n banking                             # List pods
kubectl logs -f deployment/banking-api -n banking       # View logs
kubectl port-forward service/banking-api-service 3000:80 -n banking # Port forward
kubectl delete namespace banking                         # Clean up

## Neo4j
# Browser: http://localhost:7474 (neo4j/password123)
# Bolt: bolt://localhost:7687

## Testing
curl http://localhost:3000/health                        # Health check
npm test                                                  # Run tests
npm run test:coverage                                     # Test with coverage

## Deployment
npm run deploy:lambda                                     # Deploy to AWS Lambda
kubectl apply -f k8s/                                     # Deploy to Kubernetes

## Database
node scripts/seed-data.js                                 # Seed database
"@ | Out-File -FilePath $commandsFile -Encoding utf8

Write-Info "Commands reference saved to: $commandsFile"

# Final success message
#Write-Host @"

#✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨
#    ONLINE BANKING API SETUP COMPLETE! 🚀
#✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨

#Happy coding! Your banking API is ready for action.
#" -ForegroundColor Green

# Return success
#exit 0