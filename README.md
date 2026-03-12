# startup_project_04_online_banking_api
"Serverless Online Banking API with Neo4j and Kubernetes"


# Online Banking API – Serverless + Neo4j + Kubernetes

A production-grade banking backend designed for high scalability. Built with Express.js, Neo4j, and deployable to AWS Lambda or Kubernetes.

## Features
- ✅ **Graph Database**: Neo4j for accounts and transactions with ACID compliance.
- ✅ **JWT Authentication**: Secure endpoints.
- ✅ **Idempotency Keys**: Prevent duplicate transfers.
- ✅ **Horizontal Scaling**: Kubernetes HPA based on CPU/memory.
- ✅ **Serverless Ready**: Deploy to AWS Lambda via Serverless Framework.
- ✅ **Docker Compose**: Local development with Neo4j.
- ✅ **CI/CD**: GitHub Actions with testing and deployment to AWS ECR/Lambda.

## Architecture
- Express API (runs in Lambda or K8s pod)
- Neo4j (managed cloud or self-hosted)
- Idempotency handled via transaction records
- Horizontal scaling via HPA (K8s) or Lambda concurrency

## Deployment Options

### Kubernetes
```bash
kubectl create namespace banking
kubectl apply -f k8s/
